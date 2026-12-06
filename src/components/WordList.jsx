import React, { useState, useEffect, useMemo, useRef } from 'react';
import WordCard from './WordCard';
import { useWords } from '../context/WordContext';
import { X, Check, Shuffle } from 'lucide-react';
import { buildQueue, insertRandomly } from '../utils/deck';

const SwipeableCard = ({ word, onSwipeLeft, onSwipeRight, isTop, zIndex, leftLabel, rightLabel }) => {
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [dragging, setDragging] = useState(false);
    const [startPos, setStartPos] = useState({ x: 0, y: 0 });

    const handleTouchStart = (e) => {
        if (!isTop) return;
        // avoid dragging if they tap on a button inside card-actions
        if (e.target.closest('button') || e.target.closest('.action-btn')) return;

        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        setStartPos({ x: clientX, y: clientY });
        setDragging(true);
    };

    const handleTouchMove = (e) => {
        if (!dragging) return;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        setOffset({
            x: clientX - startPos.x,
            y: clientY - startPos.y
        });
    };

    const handleTouchEnd = () => {
        if (!dragging) return;
        setDragging(false);
        if (offset.x > 100) {
            onSwipeRight();
        } else if (offset.x < -100) {
            onSwipeLeft();
        } else {
            setOffset({ x: 0, y: 0 }); // snap back
        }
    };

    const rotate = offset.x * 0.05;

    // Scale down cards behind the top one
    const calcScale = isTop ? 1 : 1 - (Math.abs(zIndex) * 0.05);
    const translateY = isTop ? offset.y : offset.y + (Math.abs(zIndex) * 15);

    return (
        <div
            style={{
                position: 'absolute',
                top: 0, left: 0, right: 0,
                height: '310px',
                zIndex: zIndex,
                transform: `translateX(${offset.x}px) translateY(${translateY}px) rotate(${rotate}deg) scale(${calcScale})`,
                transition: dragging ? 'none' : 'transform 0.3s ease-out',
                opacity: isTop ? 1 : (zIndex >= -3 ? 1 - (Math.abs(zIndex) * 0.2) : 0),
                pointerEvents: isTop ? 'auto' : 'none',
                touchAction: 'none' // Prevent default scroll when swiping
            }}
            onMouseDown={handleTouchStart}
            onMouseMove={handleTouchMove}
            onMouseUp={handleTouchEnd}
            onMouseLeave={handleTouchEnd}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
        >
            <WordCard word={word} />

            {/* Tinder style overlay tags */}
            {isTop && Math.abs(offset.x) > 30 && (
                <div style={{
                    position: 'absolute',
                    top: '30px',
                    left: offset.x > 0 ? '30px' : 'auto',
                    right: offset.x < 0 ? '30px' : 'auto',
                    border: `4px solid ${offset.x > 0 ? '#10b981' : '#ef4444'}`,
                    color: offset.x > 0 ? '#10b981' : '#ef4444',
                    background: 'white',
                    fontSize: '1.2rem',
                    fontWeight: 900,
                    padding: '5px 15px',
                    borderRadius: '12px',
                    transform: `rotate(${offset.x > 0 ? '-15deg' : '15deg'})`,
                    opacity: Math.min(Math.abs(offset.x) / 100, 1),
                    zIndex: 20,
                    pointerEvents: 'none',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.1)'
                }}>
                    {offset.x > 0 ? rightLabel : leftLabel}
                </div>
            )}
        </div>
    );
};

/**
 * Kart destesi. Sıra, deste açıldığında bir kez ağırlıklı-rastgele olarak oluşturulur (utils/deck.js)
 * ve oturum boyunca sabit kalır; favori/ezber gibi güncellemeler kartların yerini değiştirmez.
 * Oturum sırasında eklenen yeni kelimeler destenin içine rastgele serpiştirilir.
 */
const WordList = ({ words, deckKey, activeFilter }) => {
    const { words: allWords, recordReview } = useWords();
    const byId = useMemo(() => new Map(allWords.map(w => [w.id, w])), [allWords]);

    const [queue, setQueue] = useState(() => buildQueue(words));
    const [pos, setPos] = useState(0);
    const deckRef = useRef(deckKey);
    const queuedRef = useRef(null);
    if (queuedRef.current === null) queuedRef.current = new Set(queue);
    const posRef = useRef(pos);
    posRef.current = pos;

    const reshuffle = () => {
        const q = buildQueue(words);
        queuedRef.current = new Set(q);
        setQueue(q);
        setPos(0);
    };

    useEffect(() => {
        if (deckRef.current !== deckKey) {
            deckRef.current = deckKey;
            reshuffle();
            return;
        }
        const fresh = words.filter(w => !queuedRef.current.has(w.id));
        if (fresh.length === 0) return;
        const freshIds = buildQueue(fresh);
        freshIds.forEach(id => queuedRef.current.add(id));
        setQueue(prev => insertRandomly(prev, posRef.current, freshIds));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [deckKey, words]);

    // Silinmiş kelimeleri atlayarak sıradaki (en fazla 4) kart
    const upcoming = useMemo(() => {
        const out = [];
        for (let i = pos; i < queue.length && out.length < 4; i++) {
            const w = byId.get(queue[i]);
            if (w) out.push({ word: w, index: i });
        }
        return out;
    }, [queue, pos, byId]);

    const total = useMemo(() => queue.filter(id => byId.has(id)).length, [queue, byId]);
    const done = useMemo(() => queue.slice(0, pos).filter(id => byId.has(id)).length, [queue, pos, byId]);

    const emptyMessages = {
        all: "Bu bölümde öğrenilecek kelime yok. + butonuyla kelime ekleyebilirsin!",
        favorites: "Henüz favori kelimeniz yok. Kalp ikonuna basarak ekleyebilirsiniz!",
        study: "Çalışma listeniz boş. Tekrar etmek istediğiniz kelimeleri buraya ekleyin!",
        memorized: "Henüz hiç kelime ezberlemedin. Sağa kaydırarak kelimeleri buraya gönderebilirsin!"
    };

    if (total === 0 && words.length === 0) {
        return (
            <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', minHeight: '40vh'
            }}>
                <div style={{ fontSize: '4rem', marginBottom: '20px' }}>📚</div>
                <h3 style={{ marginBottom: '10px' }}>Listeniz Boş</h3>
                <p style={{ maxWidth: '280px' }}>{emptyMessages[activeFilter]}</p>
            </div>
        );
    }

    const top = upcoming[0];

    if (!top) {
        return (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)', minHeight: '40vh', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: '4rem', marginBottom: '20px' }}>🎉</div>
                <h2 style={{ color: 'var(--primary)', marginBottom: '10px' }}>Harikasın!</h2>
                <p>Bu destedeki tüm kartları gözden geçirdin.</p>
                <button onClick={reshuffle} className="btn btn-primary" style={{ marginTop: '20px', alignSelf: 'center' }}>
                    <Shuffle size={18} /> Yeniden Karıştır ve Başla
                </button>
            </div>
        );
    }

    const isMemorizedTab = activeFilter === 'memorized';

    const advance = () => setPos(top.index + 1);

    const onSwipeLeft = () => {
        // Ezberlenenler sekmesinde sola kaydırma "ezberden çıkar" anlamına gelir
        recordReview(top.word.id, false, isMemorizedTab ? { isMemorized: false } : {});
        advance();
    };

    const onSwipeRight = () => {
        recordReview(top.word.id, true, isMemorizedTab ? {} : { isMemorized: true });
        advance();
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '0 20px' }} className="animate-fade-in">
            <div style={{ position: 'relative', height: '330px', width: '100%', margin: '0 auto' }}>
                {upcoming.map(({ word }, i) => (
                    <SwipeableCard
                        key={word.id}
                        word={word}
                        isTop={i === 0}
                        zIndex={-i}
                        onSwipeLeft={onSwipeLeft}
                        onSwipeRight={onSwipeRight}
                        leftLabel={isMemorizedTab ? 'TEKRAR' : 'GEÇ'}
                        rightLabel={isMemorizedTab ? 'BİLİYORUM' : 'EZBERLENDİ'}
                    />
                )).reverse() /* Top card rendered last safely */}
            </div>

            {/* Bottom Controls */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '40px' }}>
                <button onClick={onSwipeLeft} title={isMemorizedTab ? 'Ezberden çıkar' : 'Geç'} style={{ width: '58px', height: '58px', borderRadius: '50%', background: 'white', color: '#ef4444', border: 'none', boxShadow: '0 8px 15px rgba(239, 68, 68, 0.2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'transform 0.2s' }} onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.95)'} onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}>
                    <X size={32} strokeWidth={3} />
                </button>
                <button onClick={onSwipeRight} title={isMemorizedTab ? 'Biliyorum' : 'Ezberledim'} style={{ width: '58px', height: '58px', borderRadius: '50%', background: 'white', color: '#10b981', border: 'none', boxShadow: '0 8px 15px rgba(16, 185, 129, 0.2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'transform 0.2s' }} onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.95)'} onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}>
                    <Check size={32} strokeWidth={3} />
                </button>
            </div>

            <div className="progress-container">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div className="progress-text">
                        {Math.min(done + 1, total)} / {total}
                    </div>
                    <button className="crumb" onClick={reshuffle} title="Desteyi yeniden karıştır">
                        <Shuffle size={14} /> Karıştır
                    </button>
                </div>
                <div className="progress-bar-bg" style={{ width: '150px' }}>
                    <div className="progress-bar-fill" style={{ width: `${total ? (Math.min(done + 1, total) / total) * 100 : 0}%` }}></div>
                </div>
            </div>
        </div>
    );
};

export default WordList;
