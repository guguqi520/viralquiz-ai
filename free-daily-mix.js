// Deterministic daily FREE selection from existing reviewed public quiz bank.
// Changes each shared calendar day, without claiming new AI publication.
// Never calls an API, collects user data or reads private/adult content.
function dailyFreeMix(groups, date, visitorSeed = "") {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Array.isArray(groups)) return [];
  const stamp=Date.parse(date+"T00:00:00Z");
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0,10)!==date)
    return [];
  const day=Math.floor(stamp/86400000);
  if (typeof visitorSeed!=="string" || visitorSeed.length>80 ||
      /[^a-zA-Z0-9_-]/.test(visitorSeed)) return [];
  // A device-specific schedule varies the category mix without extra AI calls.
  // The unpersonalized version preserves the original shared 2/2/1 mix.
  let code=0;
  for(const char of visitorSeed)code=Math.imul(code^char.charCodeAt(0),16777619)>>>0;
  const layouts=[
    [["logic",2],["trivia",2],["visual",1]],
    [["logic",1],["trivia",2],["visual",2]],
    [["logic",2],["trivia",1],["visual",2]]
  ];
  const layout=visitorSeed?layouts[(day+code)%layouts.length]:layouts[0];
  const chosen=[];
  const used=new Set();
  const fingerprint=q=>JSON.stringify([
    q[0].normalize("NFKC").trim().toLowerCase(),q[2],q[3]
  ]);
  // Shuffle independently per category and stable bank revision, not each day.
  // A rolling index avoids repeating an item on consecutive days whenever
  // that category has enough distinct choices.
  for(const [category,amount] of layout) {
    const group=groups.find(item=>item&&item.id===category);
    if(!group||!Array.isArray(group.q))return [];
    const unique=new Map();
    for(const q of group.q){
      if(!Array.isArray(q)||q.length!==4||
         typeof q[0]!=="string"||typeof q[1]!=="string"||
         !Array.isArray(q[2])||q[2].length<2||
         !Number.isInteger(q[3])||q[3]<0||q[3]>=q[2].length)continue;
      const key=fingerprint(q);
      if(!unique.has(key))unique.set(key,q);
    }
    const pool=[...unique.values()];
    if(pool.length<amount)return [];
    let seed=2166136261;
    const signature="viralquiz-free-mix-v3:"+visitorSeed+":"+category+":"+pool.length+
      ":"+pool.map(q=>fingerprint(q)).join("\u001f");
    for(const char of signature)
      seed=Math.imul(seed^char.charCodeAt(0),16777619)>>>0;
    const random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    };
    for(let i=pool.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    const start=((day*amount)%pool.length+pool.length)%pool.length;
    let picked=0;
    for(let offset=0;offset<pool.length;offset++){
      const q=pool[(start+offset)%pool.length];
      const key=fingerprint(q);
      if(used.has(key))continue;
      chosen.push(q);used.add(key);
      if(++picked===amount)break;
    }
    if(picked!==amount)return [];
  }
  return chosen; // Existing, published questions, not AI-generated new content.
}
