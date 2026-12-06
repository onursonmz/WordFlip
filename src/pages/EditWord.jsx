import React, { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useWords } from '../context/WordContext';
import WordForm from '../components/WordForm';

const EditWord = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const { words, updateWord, deleteWord, canEdit, loadingWords } = useWords();
    const word = words.find(w => w.id === id);

    useEffect(() => {
        if (!loadingWords && !word) navigate('/');
    }, [loadingWords, word, navigate]);

    if (!word) return null;

    const checkDuplicate = (english) => {
        const n = english.trim().toLowerCase();
        const existing = words.find(w => w.id !== id && (w.englishWord || '').trim().toLowerCase() === n);
        return existing ? `"${existing.englishWord}" zaten bu alanda var.` : null;
    };

    const handleSubmit = (data) => {
        updateWord(id, data).catch(err => alert('Kelime güncellenemedi: ' + err.message));
        navigate('/');
    };

    const handleDelete = () => {
        if (window.confirm('Bu kelimeyi kalıcı olarak silmek istediğinize emin misiniz?')) {
            deleteWord(id);
            navigate('/');
        }
    };

    return (
        <div className="animate-fade-in">
            <div className="view-header" style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: '8px' }}>
                    <ChevronLeft size={24} />
                </button>
                <h2 className="view-title">Kelimeyi Düzenle</h2>
            </div>

            {canEdit(word) ? (
                <div style={{ marginTop: '8px' }}>
                    <WordForm
                        key={word.id}
                        initialData={word}
                        onSubmit={handleSubmit}
                        onDelete={handleDelete}
                        submitLabel="Kaydet"
                        checkDuplicate={checkDuplicate}
                    />
                </div>
            ) : (
                <div className="container" style={{ marginTop: '20px' }}>
                    <div className="alert-error">
                        Bu kelimeyi {word.addedByName || 'başka bir üye'} ekledi. Ortak gruplarda kelimeyi sadece ekleyen kişi veya grubu kuran kişi düzenleyebilir.
                    </div>
                </div>
            )}
        </div>
    );
};

export default EditWord;
