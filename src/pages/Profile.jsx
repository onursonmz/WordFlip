import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWords } from '../context/WordContext';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    ChevronLeft, LogOut, Copy, UserPlus, CheckCircle, Users, Plus, RotateCcw, Trash2, Loader2, ArrowRightLeft, Settings
} from 'lucide-react';

const copyText = async (text) => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        window.prompt('Kopyalamak için seç:', text);
        return false;
    }
};

const Profile = () => {
    const { user, userData, logout, deleteAccount } = useAuth();
    const {
        groups, spaceId, switchSpace, createGroup, joinGroup, leaveGroup,
        resetProgress, deleteAllPersonalData, getForeignPersonalWords, moveWordsToGroup, deleteWordsByIds
    } = useWords();
    const navigate = useNavigate();
    const location = useLocation();
    const isGuest = !!user?.isGuest;

    const [newGroupName, setNewGroupName] = useState('');
    const [joinCode, setJoinCode] = useState('');
    const [busy, setBusy] = useState('');
    const [toast, setToast] = useState(null);
    const [copiedCode, setCopiedCode] = useState('');
    const [foreignWords, setForeignWords] = useState([]);
    const [moveTarget, setMoveTarget] = useState('');

    useEffect(() => {
        if (location.hash === '#groups') {
            setTimeout(() => document.getElementById('groups')?.scrollIntoView({ behavior: 'smooth' }), 100);
        }
    }, [location.hash]);

    const loadForeign = () => {
        if (isGuest) return;
        getForeignPersonalWords().then(setForeignWords).catch(err => console.error(err));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(loadForeign, [isGuest]);

    useEffect(() => {
        if (!groups.some(g => g.id === moveTarget)) setMoveTarget(groups[0]?.id || '');
    }, [groups, moveTarget]);

    const showToast = (text, type = 'success') => {
        setToast({ text, type });
        setTimeout(() => setToast(null), 3500);
    };

    const run = async (key, fn) => {
        setBusy(key);
        try {
            const message = await fn();
            if (message) showToast(message);
        } catch (e) {
            console.error(e);
            showToast(e.message || 'Bir hata oluştu.', 'error');
        } finally {
            setBusy('');
        }
    };

    const handleCreateGroup = () => run('create', async () => {
        const code = await createGroup(newGroupName);
        setNewGroupName('');
        return `Grup oluşturuldu! Kod: ${code}`;
    });

    const handleJoinGroup = () => run('join', async () => {
        if (!joinCode.trim()) throw new Error('Grup kodunu yaz.');
        const name = await joinGroup(joinCode);
        setJoinCode('');
        navigate('/');
        return `"${name}" grubuna katıldın!`;
    });

    const handleLeave = (g) => {
        if (!window.confirm(`"${g.name}" grubundan ayrılmak istiyor musun?\n\nGruba eklenen kelimeler grupta kalır, sadece sen göremezsin.`)) return;
        run(`leave-${g.id}`, async () => {
            await leaveGroup(g.id);
            return 'Gruptan ayrıldın.';
        });
    };

    const handleCopy = async (code) => {
        if (await copyText(code)) {
            setCopiedCode(code);
            setTimeout(() => setCopiedCode(''), 2000);
        }
    };

    const handleMoveForeign = () => {
        const target = groups.find(g => g.id === moveTarget);
        if (!target) return;
        if (!window.confirm(`${foreignWords.length} kelime kişisel alanından "${target.name}" grubuna taşınsın mı?`)) return;
        run('move', async () => {
            await moveWordsToGroup(foreignWords.map(w => w.id), target.id);
            setForeignWords([]);
            return `Kelimeler "${target.name}" grubuna taşındı.`;
        });
    };

    const handleDeleteForeign = () => {
        if (!window.confirm(`Başkalarının kişisel alanına eklediği ${foreignWords.length} kelime silinsin mi?`)) return;
        run('delforeign', async () => {
            await deleteWordsByIds(foreignWords.map(w => w.id));
            setForeignWords([]);
            return 'Kelimeler silindi.';
        });
    };

    const handleResetProgress = () => {
        if (!window.confirm('Tüm öğrenme ilerlemen sıfırlansın mı?\n\nEzberlediklerin, favorilerin ve çalışma listen temizlenir. Kelimelerin ve klasörlerin SİLİNMEZ.')) return;
        run('reset', async () => {
            await resetProgress();
            return 'İlerleme sıfırlandı. Tüm kelimeler yeniden "Öğrenilecekler"de.';
        });
    };

    const handleResetAll = () => {
        if (!window.confirm('HER ŞEY sıfırlansın mı?\n\nKişisel alanındaki TÜM kelimeler, klasörler ve öğrenme ilerlemen kalıcı olarak silinir. Ortak gruplardaki kelimeler başkalarına da ait olduğu için silinmez.')) return;
        if (!window.confirm('Emin misin? Bu işlem geri alınamaz.')) return;
        run('resetall', async () => {
            await deleteAllPersonalData();
            setForeignWords([]);
            switchSpace(user.uid);
            return 'Her şey sıfırlandı. Temiz bir başlangıç!';
        });
    };

    const handleDeleteAccount = () => {
        if (!window.confirm('Hesabınızı ve tüm verilerinizi silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.')) return;
        run('account', async () => {
            await deleteAllPersonalData({ leaveAllGroups: true });
            await deleteAccount();
            navigate('/login');
        });
    };

    if (!userData) return null;

    return (
        <div className="animate-fade-in container" style={{ padding: '20px 20px 60px' }}>
            <div className="view-header" style={{ padding: '10px 0', border: 'none', background: 'transparent', position: 'relative' }}>
                <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: '8px', alignSelf: 'flex-start' }}>
                    <ChevronLeft size={24} />
                    Geri
                </button>
            </div>

            <div style={{ textAlign: 'center', margin: '10px 0 24px' }}>
                <div style={{
                    width: '80px', height: '80px', borderRadius: '50%', background: userData.color, color: 'white',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', fontWeight: 'bold', margin: '0 auto',
                    backgroundImage: userData.photoURL ? `url(${userData.photoURL})` : 'none',
                    backgroundSize: 'cover', backgroundPosition: 'center',
                    border: `4px solid ${userData.color}`
                }}>
                    {!userData.photoURL && userData.displayName?.charAt(0).toUpperCase()}
                </div>
                <h2 style={{ marginTop: '10px' }}>{userData.displayName}</h2>
                {userData.email && <p style={{ color: 'var(--text-muted)' }}>{userData.email}</p>}
            </div>

            {/* ---------------- Ortak gruplar ---------------- */}
            <div className="panel" id="groups">
                <h3><Users size={20} /> Ortak Gruplar</h3>
                <p className="panel-desc">
                    Bir grup oluştur ve kodunu arkadaşlarınla ya da sınıfınla paylaş. Gruptaki herkes kelime ekleyebilir.
                    Kelimeler ortak, ama <strong>öğrendim / favori / çalışma listesi herkese özeldir</strong>.
                    Gruba eklenen kelimeler senin kişisel alanında görünmez.
                </p>

                {isGuest ? (
                    <div className="alert-error">Ortak gruplar için Google ile giriş yapmalısın.</div>
                ) : (
                    <>
                        {groups.length > 0 && (
                            <div style={{ display: 'grid', gap: '10px', marginBottom: '16px' }}>
                                {groups.map(g => (
                                    <div key={g.id} className={`group-item ${g.id === spaceId ? 'active' : ''}`}>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                {(g.members || []).length} üye{g.createdBy === user.uid ? ' · Kurucu sensin' : ''}
                                            </div>
                                            <div className="code-badge">{g.code}</div>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                            <button className="btn btn-primary btn-sm" onClick={() => handleCopy(g.code)}>
                                                {copiedCode === g.code ? <CheckCircle size={14} /> : <Copy size={14} />}
                                                {copiedCode === g.code ? 'Kopyalandı' : 'Kodu kopyala'}
                                            </button>
                                            <div style={{ display: 'flex', gap: '6px' }}>
                                                <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => { switchSpace(g.id); navigate('/'); }}>Aç</button>
                                                <button className="btn btn-danger btn-sm" style={{ flex: 1 }} disabled={busy === `leave-${g.id}`} onClick={() => handleLeave(g)}>Ayrıl</button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <label>Yeni grup oluştur</label>
                        <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
                            <input
                                className="input-field"
                                placeholder="Grup adı (örn: 10-A İngilizce)"
                                value={newGroupName}
                                onChange={(e) => setNewGroupName(e.target.value)}
                                style={{ flex: 1 }}
                            />
                            <button className="btn btn-primary" onClick={handleCreateGroup} disabled={busy === 'create'} style={{ padding: '10px 15px' }}>
                                {busy === 'create' ? <Loader2 className="animate-spin" size={20} /> : <Plus size={20} />}
                            </button>
                        </div>

                        <label>Kodla gruba katıl</label>
                        <div style={{ display: 'flex', gap: '10px' }}>
                            <input
                                className="input-field"
                                placeholder="6 haneli kod (örn: K7P2QX)"
                                value={joinCode}
                                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                                maxLength={8}
                                autoCapitalize="characters"
                                style={{ flex: 1, letterSpacing: '2px', fontWeight: 600 }}
                            />
                            <button className="btn btn-primary" onClick={handleJoinGroup} disabled={busy === 'join'} style={{ padding: '10px 15px' }}>
                                {busy === 'join' ? <Loader2 className="animate-spin" size={20} /> : <UserPlus size={20} />}
                            </button>
                        </div>
                    </>
                )}
            </div>

            {/* ---------------- Eski sistemden kalan kelimeler ---------------- */}
            {foreignWords.length > 0 && (
                <div className="panel" style={{ border: '2px solid #fde68a' }}>
                    <h3><ArrowRightLeft size={20} /> Eski Ortak Kelimeler</h3>
                    <p className="panel-desc">
                        Eski sürümde arkadaşlarının eklediği <strong>{foreignWords.length} kelime</strong> senin kişisel alanına kaydedilmiş
                        ({[...new Set(foreignWords.map(w => (w.addedByName || '?').split(' ')[0]))].join(', ')}).
                        Bunları bir ortak gruba taşıyabilir veya silebilirsin.
                    </p>
                    {groups.length > 0 ? (
                        <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                            <select className="input-field" value={moveTarget} onChange={(e) => setMoveTarget(e.target.value)} style={{ flex: 1 }}>
                                {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                            </select>
                            <button className="btn btn-primary btn-sm" onClick={handleMoveForeign} disabled={busy === 'move'}>
                                {busy === 'move' ? <Loader2 className="animate-spin" size={16} /> : 'Taşı'}
                            </button>
                        </div>
                    ) : (
                        <p className="hint-text" style={{ marginBottom: '10px' }}>Taşımak için önce yukarıdan bir grup oluştur.</p>
                    )}
                    <button className="btn btn-danger btn-sm" onClick={handleDeleteForeign} disabled={busy === 'delforeign'}>
                        <Trash2 size={14} /> Bu kelimeleri sil
                    </button>
                </div>
            )}

            {/* ---------------- Ayarlar ---------------- */}
            <div className="panel">
                <h3><Settings size={20} /> Ayarlar</h3>

                <div className="setting-row">
                    <div>
                        <div style={{ fontWeight: 600 }}>İlerlemeyi sıfırla</div>
                        <div className="hint-text" style={{ marginTop: 2 }}>Ezber, favori ve çalışma listesi temizlenir. Kelimeler kalır.</div>
                    </div>
                    <button className="btn btn-outline btn-sm" onClick={handleResetProgress} disabled={busy === 'reset'}>
                        {busy === 'reset' ? <Loader2 className="animate-spin" size={14} /> : <RotateCcw size={14} />}
                        Sıfırla
                    </button>
                </div>

                <div className="setting-row">
                    <div>
                        <div style={{ fontWeight: 600, color: '#dc2626' }}>Her şeyi sıfırla</div>
                        <div className="hint-text" style={{ marginTop: 2 }}>Kişisel tüm kelimeler, klasörler ve ilerleme kalıcı olarak silinir.</div>
                    </div>
                    <button className="btn btn-danger btn-sm" onClick={handleResetAll} disabled={busy === 'resetall'}>
                        {busy === 'resetall' ? <Loader2 className="animate-spin" size={14} /> : <Trash2 size={14} />}
                        Sıfırla
                    </button>
                </div>
            </div>

            <div style={{ marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
                <button
                    className="btn btn-ghost"
                    style={{ width: '100%', color: '#64748b' }}
                    onClick={async () => { await logout(); navigate('/login'); }}
                >
                    <LogOut size={20} />
                    Çıkış Yap
                </button>

                {!isGuest && (
                    <button
                        className="btn btn-ghost"
                        style={{ width: '100%', color: '#ef4444', fontSize: '0.8rem', marginTop: '10px', opacity: 0.8 }}
                        onClick={handleDeleteAccount}
                        disabled={busy === 'account'}
                    >
                        {busy === 'account' && <Loader2 className="animate-spin" size={14} />}
                        Hesabımı ve Tüm Verilerimi Kalıcı Olarak Sil
                    </button>
                )}
            </div>

            {toast && <div className={`toast ${toast.type === 'error' ? 'error' : ''}`}>{toast.text}</div>}
        </div>
    );
};

export default Profile;
