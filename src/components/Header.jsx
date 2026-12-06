import React from 'react';
import { Search, Gamepad2, User, Users, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWords } from '../context/WordContext';

const Header = ({ searchQuery, setSearchQuery, activeFilter, setActiveFilter }) => {
    const filters = [
        { id: 'all', label: 'Öğrenilecekler' },
        { id: 'favorites', label: 'Favoriler' },
        { id: 'study', label: 'Çalışma Listesi' },
        { id: 'memorized', label: 'Ezberlenenler' }
    ];
    const navigate = useNavigate();
    const { userData } = useAuth();
    const { spaces, spaceId, switchSpace, isGuest } = useWords();

    return (
        <header className="view-header" style={{ position: 'relative', gap: '10px', padding: '16px 20px 6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h1 className="view-title" style={{ color: 'var(--primary)', letterSpacing: '-0.5px' }}>WordFlip</h1>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <button className="btn btn-ghost" style={{ padding: '8px', borderRadius: '50%', background: '#ffedd5', color: '#ea580c' }} onClick={() => navigate('/game')} title="Oyun Modu">
                        <Gamepad2 size={24} />
                    </button>

                    <button className="btn btn-ghost" style={{ padding: '4px', borderRadius: '50%' }} onClick={() => navigate('/profile')} title="Profil ve Ayarlar">
                        {userData ? (
                            <div style={{
                                width: '36px', height: '36px', borderRadius: '50%',
                                background: userData.color || 'var(--primary)', color: 'white',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontWeight: 'bold', fontSize: '16px', border: '2px solid white',
                                boxShadow: '0 2px 5px rgba(0,0,0,0.1)'
                            }}>
                                {userData.displayName?.charAt(0).toUpperCase()}
                            </div>
                        ) : (
                            <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#ccc' }}></div>
                        )}
                    </button>
                </div>
            </div>

            {/* Alan seçimi: Kişisel + ortak gruplar */}
            <div className="space-tabs">
                {spaces.map(s => (
                    <button
                        key={s.id}
                        className={`space-tab ${s.id === spaceId ? 'active' : ''}`}
                        onClick={() => switchSpace(s.id)}
                    >
                        {s.personal ? <User size={14} /> : <Users size={14} />}
                        {s.name}
                    </button>
                ))}
                {!isGuest && (
                    <button className="space-tab add" onClick={() => navigate('/profile#groups')}>
                        <Plus size={14} />
                        Ortak Grup
                    </button>
                )}
            </div>

            <div style={{ position: 'relative' }}>
                <Search
                    size={20}
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                    type="text"
                    placeholder="Kelime veya anlam ara..."
                    className="input-field"
                    style={{ paddingLeft: '44px' }}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            <div className="filter-tabs">
                {filters.map(filter => (
                    <button
                        key={filter.id}
                        className={`filter-tag ${activeFilter === filter.id ? 'active' : ''}`}
                        onClick={() => setActiveFilter(filter.id)}
                    >
                        {filter.label}
                    </button>
                ))}
            </div>
        </header>
    );
};

export default Header;
