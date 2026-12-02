// Spots golfers who probably signed up twice under slightly different spellings
// ("Sam Keith" and "Samuell Keith", "Jon Smith" and "John Smith").

const clean = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

// Same person if the last names match (or are a letter or two off, for longer names) and the
// first names match, start the same (Sam / Samuel) or are a letter or two off. One-word names
// only match when they're nearly identical. Short last initials ("Sam R" / "Sam M") must match exactly.
const close = (a: string, b: string) => {
  if (a === b) return true;
  const n = Math.min(a.length, b.length), d = distance(a, b);
  return (n >= 3 && d <= 1) || (n >= 5 && d <= 2);
};

export function looksLikeSame(a: string, b: string) {
  const x = clean(a), y = clean(b);
  if (!x || !y) return false;
  const [fx, ...lx] = x.split(" "), [fy, ...ly] = y.split(" ");
  const lastX = lx.join(" "), lastY = ly.join(" ");
  if (!lastX || !lastY) return x === y || (Math.min(x.length, y.length) >= 4 && distance(x, y) <= 1);
  const firstClose = close(fx, fy) || (fx.length >= 3 && fy.length >= 3 && fx.slice(0, 3) === fy.slice(0, 3));
  return close(lastX, lastY) && firstClose;
}

export function findDupes<T extends { id: string; name: string }>(people: T[]): [T, T][] {
  const pairs: [T, T][] = [];
  for (let i = 0; i < people.length; i++)
    for (let j = i + 1; j < people.length; j++)
      if (looksLikeSame(people[i].name, people[j].name)) pairs.push([people[i], people[j]]);
  return pairs;
}
