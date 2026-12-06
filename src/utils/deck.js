// Tekrar sırası algoritması
// -------------------------
// Kartlar her oturumda ağırlıklı rastgele sıralanır (Efraimidis–Spirakis):
//  - Az önce görülen kartın ağırlığı düşüktür -> büyük ihtimalle destenin sonuna düşer,
//    böylece aynı kartlar sık sık karşına çıkmaz.
//  - Uzun süredir görülmeyen / hiç görülmemiş kartlar öne yaklaşır ama yine karışık gelir
//    (en son eklenen kelime en sonda kalmaz).
//  - "Bilmiyorum" dediğin ve çalışma listesindeki kartlar biraz daha öne çekilir.
const HOUR = 60 * 60 * 1000;
const NEVER_SEEN_HOURS = 24 * 7;

export const cardWeight = (word, now = Date.now()) => {
    const hours = word.lastSeen ? Math.max(0, (now - word.lastSeen) / HOUR) : NEVER_SEEN_HOURS;
    let weight = 1 + Math.log2(1 + Math.min(hours, 24 * 30));
    weight += Math.min(word.wrong || 0, 5) * 0.5;
    if (word.isInStudyList) weight += 1;
    return weight;
};

export const buildQueue = (words) => {
    const now = Date.now();
    return words
        .map(w => ({ id: w.id, key: Math.pow(Math.random(), 1 / cardWeight(w, now)) }))
        .sort((a, b) => b.key - a.key)
        .map(x => x.id);
};

// Oturum sırasında eklenen yeni kartları, şu anki karttan sonra rastgele yerlere serpiştirir.
export const insertRandomly = (queue, currentPos, ids) => {
    const next = [...queue];
    ids.forEach(id => {
        const min = Math.min(currentPos + 1, next.length);
        const idx = min + Math.floor(Math.random() * (next.length - min + 1));
        next.splice(idx, 0, id);
    });
    return next;
};
