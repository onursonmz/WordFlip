export const sortByName = (a, b) =>
    (a.name || '').localeCompare(b.name || '', 'tr', { numeric: true, sensitivity: 'base' });

// Üst klasörü silinmiş (yetim) klasörler ana dizinde gösterilir.
const effectiveParent = (folder, ids) =>
    folder.parentId && ids.has(folder.parentId) ? folder.parentId : null;

export const childFolders = (folders, parentId) => {
    const ids = new Set(folders.map(f => f.id));
    return folders
        .filter(f => effectiveParent(f, ids) === (parentId || null))
        .sort(sortByName);
};

// Klasörün kendisi + tüm alt klasörlerinin id'leri
export const descendantIds = (folders, rootId) => {
    const result = new Set([rootId]);
    const queue = [rootId];
    while (queue.length) {
        const id = queue.shift();
        folders.forEach(f => {
            if (f.parentId === id && !result.has(f.id)) {
                result.add(f.id);
                queue.push(f.id);
            }
        });
    }
    return result;
};

// Kökten verilen klasöre kadar olan yol: [A1, Unit 1, ...]
export const folderPath = (folders, id) => {
    const byId = new Map(folders.map(f => [f.id, f]));
    const path = [];
    const seen = new Set();
    let cur = byId.get(id);
    while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        path.unshift(cur);
        cur = cur.parentId ? byId.get(cur.parentId) : null;
    }
    return path;
};

// <select> için düz liste: "A1", "A1 / Unit 1", ...
export const folderOptions = (folders) => {
    const out = [];
    const walk = (parentId, prefix) => {
        childFolders(folders, parentId).forEach(f => {
            const label = prefix ? `${prefix} / ${f.name}` : f.name;
            out.push({ id: f.id, label });
            walk(f.id, label);
        });
    };
    walk(null, '');
    return out;
};
