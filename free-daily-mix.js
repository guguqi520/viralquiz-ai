// Deterministic daily FREE selection from existing reviewed public quiz bank.
// No API request, user data, adult content, new question claim, or publication.
function dailyFreeMix(groups, date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Array.isArray(groups)) return [];
  let seed = 2166136261;
  for (const char of date + ":viralquiz-free-mix-v1")
    seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const chosen = [];
  const used = new Set();
  // Protect a round from repeated question/answer combinations across categories.
  const fingerprint = q => JSON.stringify([q[0].trim().toLowerCase(),q[2],q[3]]);
  for (const [category, amount] of [["logic",2],["trivia",2],["visual",1]]) {
    const group = groups.find(item => item && item.id === category);
    if (!group || !Array.isArray(group.q)) return [];
    const valid = group.q.filter(q =>
      Array.isArray(q) && q.length === 4 &&
      typeof q[0] === "string" && typeof q[1] === "string" &&
      Array.isArray(q[2]) && q[2].length >= 2 &&
      Number.isInteger(q[3]) && q[3] >= 0 && q[3] < q[2].length);
    if (valid.length < amount) return [];
    const pool = [...valid];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let picked = 0;
    for (const q of pool) {
      const key = fingerprint(q);
      if (used.has(key)) continue;
      used.add(key);
      chosen.push(q);
      if (++picked === amount) break;
    }
    if (picked !== amount) return [];
  }
  return chosen;  // Already-published questions, not new/generated.
}
