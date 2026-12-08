// Device-only free category quest. Completion is not a score or a daily streak.
const FREE_QUEST_CATEGORIES = Object.freeze(["logic", "trivia", "visual"]);
function freeQuestSanitize(value) {
  if (!Array.isArray(value)) return [];
  return FREE_QUEST_CATEGORIES.filter(id => value.includes(id));
}
function freeQuestMark(completed, id) {
  const safe = freeQuestSanitize(completed);
  if (!FREE_QUEST_CATEGORIES.includes(id)) return safe;
  return FREE_QUEST_CATEGORIES.filter(category => safe.includes(category) || category === id);
}
function freeQuestNext(completed, current) {
  const safe = freeQuestSanitize(completed);
  const missing = FREE_QUEST_CATEGORIES.filter(category => !safe.includes(category) && category !== current);
  if (missing.length) return missing[0];
  const index = FREE_QUEST_CATEGORIES.indexOf(current);
  return FREE_QUEST_CATEGORIES[(index + 1) % FREE_QUEST_CATEGORIES.length];
}
