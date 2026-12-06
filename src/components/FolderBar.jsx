import React, { useMemo, useState } from 'react';
import { Folder, FolderOpen, FolderPlus, ChevronRight, MoreHorizontal, Pencil, Trash2, Home } from 'lucide-react';
import { useWords } from '../context/WordContext';
import { childFolders, descendantIds, folderPath } from '../utils/folders';

const FolderBar = () => {
    const {
        folders, words, currentFolderId, setCurrentFolderId,
        createFolder, renameFolder, deleteFolder, canManageFolder
    } = useWords();
    const [menuOpen, setMenuOpen] = useState(false);

    const path = useMemo(() => (currentFolderId ? folderPath(folders, currentFolderId) : []), [folders, currentFolderId]);
    const current = path[path.length - 1] || null;
    const children = useMemo(() => childFolders(folders, currentFolderId), [folders, currentFolderId]);

    // Her alt klasör için (kendi alt klasörleri dahil) kelime sayısı
    const counts = useMemo(() => {
        const direct = {};
        words.forEach(w => { if (w.folderId) direct[w.folderId] = (direct[w.folderId] || 0) + 1; });
        const result = {};
        children.forEach(f => {
            let total = 0;
            descendantIds(folders, f.id).forEach(id => { total += direct[id] || 0; });
            result[f.id] = total;
        });
        return result;
    }, [words, folders, children]);

    const open = (id) => {
        setMenuOpen(false);
        setCurrentFolderId(id);
    };

    const handleCreate = async () => {
        const name = window.prompt(current ? `"${current.name}" içinde yeni klasör adı:` : 'Yeni klasör adı (örn: A1):');
        if (!name || !name.trim()) return;
        try {
            await createFolder(name, currentFolderId);
        } catch (e) {
            alert('Klasör oluşturulamadı: ' + e.message);
        }
    };

    const handleRename = async () => {
        setMenuOpen(false);
        const name = window.prompt('Klasörün yeni adı:', current.name);
        if (!name || !name.trim() || name.trim() === current.name) return;
        try {
            await renameFolder(current.id, name);
        } catch (e) {
            alert('Klasör yeniden adlandırılamadı: ' + e.message);
        }
    };

    const handleDelete = async () => {
        setMenuOpen(false);
        if (!window.confirm(`"${current.name}" klasörü silinsin mi?\n\nİçindeki kelimeler ve alt klasörler silinmez, bir üst klasöre taşınır.`)) return;
        try {
            await deleteFolder(current.id);
        } catch (e) {
            alert('Klasör silinemedi: ' + e.message);
        }
    };

    return (
        <div className="folder-bar">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div className="breadcrumb">
                    <button className={`crumb ${!current ? 'current' : ''}`} onClick={() => open(null)}>
                        <Home size={14} /> Tümü
                    </button>
                    {path.map((f, i) => (
                        <React.Fragment key={f.id}>
                            <ChevronRight size={14} color="#cbd5e1" style={{ flexShrink: 0 }} />
                            <button
                                className={`crumb ${i === path.length - 1 ? 'current' : ''}`}
                                onClick={() => open(f.id)}
                            >
                                {i === path.length - 1 && <FolderOpen size={14} />}
                                {f.name}
                            </button>
                        </React.Fragment>
                    ))}
                </div>
                {current && canManageFolder(current) && (
                    <button className="crumb" onClick={() => setMenuOpen(!menuOpen)} title="Klasör işlemleri">
                        <MoreHorizontal size={18} />
                    </button>
                )}
            </div>

            {menuOpen && current && (
                <div className="folder-menu animate-fade-in">
                    <button className="btn btn-outline btn-sm" onClick={handleRename}>
                        <Pencil size={14} /> Yeniden adlandır
                    </button>
                    <button className="btn btn-danger btn-sm" onClick={handleDelete}>
                        <Trash2 size={14} /> Klasörü sil
                    </button>
                </div>
            )}

            <div className="chip-row">
                {children.map(f => (
                    <button key={f.id} className="folder-chip" onClick={() => open(f.id)}>
                        <Folder size={15} />
                        {f.name}
                        <span className="count">{counts[f.id] || 0}</span>
                    </button>
                ))}
                <button className="folder-chip add" onClick={handleCreate}>
                    <FolderPlus size={15} />
                    {children.length === 0 ? (current ? 'Alt klasör' : 'Klasör oluştur') : 'Yeni'}
                </button>
            </div>
        </div>
    );
};

export default FolderBar;
