import React, { useState, useMemo } from 'react';
import Header from '../components/Header';
import FolderBar from '../components/FolderBar';
import WordList from '../components/WordList';
import FAB from '../components/FAB';
import { useWords } from '../context/WordContext';
import { Loader2 } from 'lucide-react';

const Home = () => {
    const { scopedWords, loadingWords, spaceId, currentFolderId } = useWords();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all'); // all, favorites, study, memorized

    const q = searchQuery.trim().toLocaleLowerCase('tr');

    const filteredWords = useMemo(() => scopedWords.filter(word => {
        if (q) {
            const haystack = [word.englishWord, word.turkishMeaning, ...(word.otherMeanings || [])]
                .join(' ')
                .toLocaleLowerCase('tr');
            if (!haystack.includes(q)) return false;
        }

        if (activeFilter === 'memorized') return word.isMemorized;
        if (word.isMemorized) return false; // Ezberlenenler diğer listelerde görünmesin

        if (activeFilter === 'favorites') return word.isFavorite;
        if (activeFilter === 'study') return word.isInStudyList;

        return true;
    }), [scopedWords, q, activeFilter]);

    // Bu anahtar değişince deste yeniden karıştırılır
    const deckKey = `${spaceId}|${currentFolderId || ''}|${activeFilter}|${q}`;

    return (
        <main style={{ paddingBottom: '110px' }}>
            <Header
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                activeFilter={activeFilter}
                setActiveFilter={setActiveFilter}
            />
            <FolderBar />
            {loadingWords ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '40vh', color: 'var(--primary)' }}>
                    <Loader2 className="animate-spin" size={40} style={{ marginBottom: '10px' }} />
                    <p style={{ fontWeight: 500 }}>Kelimeler yükleniyor...</p>
                </div>
            ) : (
                <WordList words={filteredWords} deckKey={deckKey} activeFilter={activeFilter} />
            )}
            <FAB />
        </main>
    );
};

export default Home;
