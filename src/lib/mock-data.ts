/**
 * MOCK DATA. Fictional people and notes so the social side can be tried immediately.
 * None of these accounts exist on X. Replaced by Supabase once the backend is connected.
 */
import type { AppState, Folder, Note, User, Visibility } from "./types";

const H = 3600000;
const D = 24 * H;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s: string) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/_(.+?)_/g, "<em>$1</em>")
    .replace(/(https?:\/\/[^\s)]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer nofollow">$1</a>');

/** Tiny markdown-ish → HTML, only for writing the mock notes below. */
export function md(src: string) {
  const lines = src.trim().split("\n").map((l) => l.trim());
  let out = `<h1>${inline(lines[0])}</h1>`;
  let list: "ul" | "ol" | "task" | null = null;
  const close = () => {
    if (list === "ul") out += "</ul>";
    if (list === "ol") out += "</ol>";
    if (list === "task") out += "</ul>";
    list = null;
  };
  const open = (k: "ul" | "ol" | "task") => {
    if (list === k) return;
    close();
    out += k === "ul" ? "<ul>" : k === "ol" ? "<ol>" : '<ul data-type="taskList">';
    list = k;
  };
  for (const l of lines.slice(1)) {
    if (!l) {
      close();
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^\[( |x)\] (.*)/))) {
      open("task");
      out += `<li data-type="taskItem" data-checked="${m[1] === "x"}"><label><input type="checkbox"${m[1] === "x" ? " checked" : ""}><span></span></label><div><p>${inline(m[2])}</p></div></li>`;
    } else if ((m = l.match(/^- (.*)/))) {
      open("ul");
      out += `<li><p>${inline(m[1])}</p></li>`;
    } else if ((m = l.match(/^\d+\. (.*)/))) {
      open("ol");
      out += `<li><p>${inline(m[1])}</p></li>`;
    } else if ((m = l.match(/^## (.*)/))) {
      close();
      out += `<h2>${inline(m[1])}</h2>`;
    } else if ((m = l.match(/^> (.*)/))) {
      close();
      out += `<blockquote><p>${inline(m[1])}</p></blockquote>`;
    } else {
      close();
      out += `<p>${inline(l)}</p>`;
    }
  }
  close();
  return out;
}

export const ME_ID = "u_milan";
export const FIRST_NOTE_ID = "n_first";

const users: User[] = [
  { id: ME_ID, handle: "milan", name: "Milan", bio: "Building Openly. Thinking in public.", hue: 210, xId: "mock-100001", joinedAt: -40 * D },
  { id: "u_sofia", handle: "sofiamarin", name: "Sofia Marín", bio: "Product designer. Collecting typefaces, books and quiet ideas.", hue: 12, xId: "mock-100002", joinedAt: -300 * D, location: "Lisbon" },
  { id: "u_daniel", handle: "dokafor", name: "Daniel Okafor", bio: "Second-time founder. I write down every idea, most of them bad.", hue: 150, xId: "mock-100003", joinedAt: -420 * D, location: "Lagos · London" },
  { id: "u_hana", handle: "hanasato", name: "Hana Sato", bio: "ML researcher. Notes on papers, interpretability and the occasional poem.", hue: 280, xId: "mock-100004", joinedAt: -200 * D, location: "Tokyo" },
  { id: "u_theo", handle: "theolind", name: "Theo Lindqvist", bio: "Writer. Keeping a public diary since 2025.", hue: 45, xId: "mock-100005", joinedAt: -365 * D, location: "Stockholm" },
  { id: "u_priya", handle: "priyabuilds", name: "Priya Raman", bio: "Engineer. Learning Rust, cooking badly, linking generously.", hue: 330, xId: "mock-100006", joinedAt: -150 * D, location: "Bengaluru" },
  { id: "u_amara", handle: "amaranwosu", name: "Amara Nwosu", bio: "Architect. Notes on buildings, light and the cities I walk through.", hue: 25, xId: "mock-100008", joinedAt: -260 * D, location: "Accra" },
  { id: "u_lukas", handle: "lukasbrandt", name: "Lukas Brandt", bio: "Energy analyst. Charts I can't stop thinking about.", hue: 95, xId: "mock-100009", joinedAt: -180 * D, location: "Berlin" },
  { id: "u_kenji", handle: "kenjimori", name: "Kenji Mori", bio: "Making a small game about lighthouses. Devlog and design notes.", hue: 230, xId: "mock-100010", joinedAt: -120 * D, location: "Osaka" },
  { id: "u_clara", handle: "claraweiss", name: "Clara Weiss", bio: "History PhD. I fall into archives and write down what I find.", hue: 355, xId: "mock-100011", joinedAt: -330 * D, location: "Vienna" },
  { id: "u_tomas", handle: "tomasrivera", name: "Tomás Rivera", bio: "Product manager. Trying to write more and meet less.", hue: 170, xId: "mock-100012", joinedAt: -75 * D, location: "Mexico City" },
  { id: "u_noor", handle: "noorhaddad", name: "Noor Haddad", bio: "Translator between Arabic and English. Collecting words that don't travel.", hue: 300, xId: "mock-100013", joinedAt: -210 * D, location: "Amman" },
  { id: "u_sam", handle: "samwhit", name: "Sam Whitfield", bio: "Running coach. Training logs and slow thoughts from long runs.", hue: 60, xId: "mock-100014", joinedAt: -60 * D, location: "Leeds" },
  { id: "u_marcus", handle: "marcusbell", name: "Marcus Bell", bio: "Ex-teacher, now reading philosophy full time.", hue: 190, xId: "mock-100007", joinedAt: -90 * D, location: "Edinburgh" },
];

type FSpec = [id: string, owner: string, name: string, vis: Visibility];
const folderSpecs: FSpec[] = [
  ["f_m_notes", ME_ID, "Notes", "private"],
  ["f_m_random", ME_ID, "Random thoughts", "public"],
  ["f_m_links", ME_ID, "Interesting links", "public"],
  ["f_m_biz", ME_ID, "Business ideas", "private"],
  ["f_m_diary", ME_ID, "Personal diary", "private"],

  ["f_s_reading", "u_sofia", "Reading list", "public"],
  ["f_s_field", "u_sofia", "Field notes", "public"],
  ["f_s_type", "u_sofia", "Typography", "public"],
  ["f_s_private", "u_sofia", "Notes", "private"],

  ["f_d_ideas", "u_daniel", "Business ideas", "public"],
  ["f_d_links", "u_daniel", "Interesting links", "public"],
  ["f_d_lessons", "u_daniel", "Founder lessons", "public"],
  ["f_d_private", "u_daniel", "Fundraising", "private"],

  ["f_h_ai", "u_hana", "AI & technology", "public"],
  ["f_h_papers", "u_hana", "Paper notes", "public"],
  ["f_h_poems", "u_hana", "Poems", "public"],

  ["f_t_diary", "u_theo", "Personal diary", "public"],
  ["f_t_books", "u_theo", "Books", "public"],
  ["f_t_random", "u_theo", "Random thoughts", "public"],

  ["f_p_links", "u_priya", "Interesting links", "public"],
  ["f_p_rust", "u_priya", "Learning Rust", "public"],
  ["f_p_cook", "u_priya", "Cooking", "public"],

  ["f_mb_phil", "u_marcus", "Philosophy", "public"],
  ["f_mb_books", "u_marcus", "Books", "public"],
  ["f_a_build", "u_amara", "Buildings I love", "public"],
  ["f_a_sketch", "u_amara", "Sketchbook notes", "public"],
  ["f_l_energy", "u_lukas", "Energy notes", "public"],
  ["f_l_charts", "u_lukas", "Charts", "public"],
  ["f_k_dev", "u_kenji", "Devlog", "public"],
  ["f_k_design", "u_kenji", "Game design", "public"],
  ["f_c_rabbit", "u_clara", "History rabbit holes", "public"],
  ["f_c_archive", "u_clara", "Archive finds", "public"],
  ["f_tr_product", "u_tomas", "Product thinking", "public"],
  ["f_tr_random", "u_tomas", "Random thoughts", "public"],
  ["f_n_words", "u_noor", "Words that don't travel", "public"],
  ["f_n_trans", "u_noor", "Translations", "public"],
  ["f_sw_log", "u_sam", "Training log", "public"],
  ["f_sw_run", "u_sam", "Running thoughts", "public"],
];

type NSpec = {
  id: string;
  f: string;
  created: number; // hours ago
  updated?: number; // hours ago
  vis?: Visibility;
  pin?: boolean;
  body: string;
};

const noteSpecs: NSpec[] = [
  // ——— Milan (the signed-in mock user)
  { id: "n_m1", f: "f_m_random", created: 30, updated: 3, vis: "public", pin: true, body: `
Things I believe about notes
Most good ideas start as a sentence you almost didn't write down.
- A note doesn't need an audience to be worth writing.
- But some notes get better when someone else can see them.
- Notes should be allowed to stay unfinished forever.
The best notebooks I've seen are messy, honest and slowly getting smarter.` },
  { id: "n_m2", f: "f_m_links", created: 72, updated: 26, vis: "public", body: `
Links worth keeping
- How to take smart notes, a summary: https://en.wikipedia.org/wiki/Zettelkasten
- Paul Graham on writing: https://paulgraham.com/writes.html
- The Apple Notes team's design choices are underrated. Small, calm, fast.
Will keep adding to this one.` },
  { id: "n_m3", f: "f_m_biz", created: 50, updated: 5, vis: "private", body: `
Openly launch plan
[x] Prototype of the three-column notebook
[x] Mock people and notebooks
[ ] Real X sign-in
[ ] Ask 20 friends to keep a public folder for two weeks
[ ] Landing page: Think in public.
Question to answer: do people write without being prompted?` },
  { id: "n_m4", f: "f_m_diary", created: 20, vis: "private", body: `
Monday
Long walk this morning. Realised I have been reading other people's notes more than their tweets lately. That's probably the whole idea.` },
  { id: "n_m5", f: "f_m_notes", created: 4, vis: "private", body: `
Groceries
[ ] Oat milk
[x] Coffee beans
[ ] Lemons
[ ] Bread` },
  { id: "n_m6", f: "f_m_random", created: 140, vis: "private", body: `
Half-formed: social media as weather
Feeds feel like weather. Notebooks feel like climate. Not ready to share this one yet.` },

  // ——— Sofia
  { id: "n_s1", f: "f_s_reading", created: 2400, updated: 2, vis: "public", pin: true, body: `
Books I'm reading in 2026
## Now
- _The Shape of Design_ by Frank Chimero
- _Thinking with Type_ by Ellen Lupton
## Finished
1. _A Pattern Language_ (slowly, a few patterns a night)
2. _The Design of Everyday Things_, reread
3. _Steal Like an Artist_
## Up next
- _Grid Systems in Graphic Design_
Recommendations welcome. I'll keep this list updated all year.` },
  { id: "n_s2", f: "f_s_field", created: 9, vis: "public", body: `
Tram 28, notes from the window
The ticket machine has three typefaces on one panel. The warning sticker is the only one that's legible.
Old signage in Lisbon uses tiles, not paint. Nobody needs to repaint a tile.
Idea: design systems should age like tiles, not like paint.` },
  { id: "n_s3", f: "f_s_type", created: 300, updated: 48, vis: "public", body: `
Typefaces I keep coming back to
- **Söhne** for interfaces that want to feel quietly confident
- **GT Sectra** when I want a serif with edges
- **Inter** because it just works at 13px
- **Iowan Old Style** for long reading
Rule of thumb: one family, two weights, four sizes. Most of my bad layouts broke this.` },
  { id: "n_s4", f: "f_s_private", created: 60, vis: "private", body: `
Portfolio refresh
Private for now. Not ready.` },
  { id: "n_s5", f: "f_s_field", created: 220, vis: "public", body: `
Things that made me smile this week
- A bakery that writes the bake time on each loaf
- A shop sign that says "Open, mostly"
- The way people in Lisbon queue without a line` },

  // ——— Daniel
  { id: "n_d1", f: "f_d_ideas", created: 9000, updated: 1, vis: "public", pin: true, body: `
Interesting startup ideas
A living list. I add to it whenever something nags at me. Most of these are bad, some might not be.
1. Repair cafes as a franchise, with booking and parts inventory
2. Insurance for freelancers that pauses when you're between contracts
3. "Strava for reading": not tracking pages, just showing what friends are reading now
4. Group buying for small restaurants' produce
5. A calm inbox for parents: school emails summarised by week
6. Second-hand office furniture marketplace with free pickup
7. Tool libraries for apartment buildings
8. Recipe cards that scale for batch cooking at small cafes
**New:** 9. Notebook-as-a-profile: people's public notes as their homepage (someone is building this, I think)` },
  { id: "n_d2", f: "f_d_lessons", created: 700, updated: 30, vis: "public", body: `
Founder lessons, second time around
- Talk to ten customers before writing code. Then talk to ten more.
- Hiring your friends is great until you need to give feedback.
- Pricing is a product decision, not a finance one.
- The first version should embarrass you a little. Not a lot.
- Write down why you made each big decision. Future you will ask.` },
  { id: "n_d3", f: "f_d_links", created: 80, vis: "public", body: `
Links from this week
- On the mom test: https://www.momtestbook.com
- Good writeup on unit economics for marketplaces: https://a16z.com
- A thread I keep rereading about saying no to good opportunities` },
  { id: "n_d4", f: "f_d_private", created: 10, vis: "private", body: `
Seed round notes
Private: names and numbers.` },
  { id: "n_d5", f: "f_d_ideas", created: 400, vis: "private", body: `
Idea I'm not ready to share
Keeping this one private within a public folder. Openly lets me.` },

  // ——— Hana
  { id: "n_h1", f: "f_h_ai", created: 2000, updated: 7, vis: "public", pin: true, body: `
Open questions in interpretability I keep thinking about
- Are features in large models stable across training runs, or just similar?
- How much of "reasoning" is retrieval of reasoning-shaped text?
- What would a useful interpretability tool look like for a non-researcher?
- Can we tell when a model is uncertain without asking it?
Updating this as I read. Disagreements welcome via X.` },
  { id: "n_h2", f: "f_h_papers", created: 28, vis: "public", body: `
Paper notes: sparse autoencoders, a quick summary
**Claim:** you can decompose activations into many more features than neurons, and many of them are human-interpretable.
**What I liked:** the honesty about dead and dense features.
**What I'm unsure about:** how much of interpretability is in the eye of the labeller.
Next: try to reproduce the toy model results this weekend.` },
  { id: "n_h3", f: "f_h_poems", created: 500, vis: "public", body: `
Gradient
Every step a little less wrong,
the loss curve learning to lie down,
and me, at 2am, learning nothing
except that I should sleep.` },
  { id: "n_h4", f: "f_h_ai", created: 120, vis: "public", body: `
Tools I actually use for research
- A plain notebook (this one)
- A reference manager I don't love
- A whiteboard I photograph every Friday
The notebook is the only one that compounds.` },

  // ——— Theo
  { id: "n_t1", f: "f_t_diary", created: 12, vis: "public", body: `
8 December
First snow in Stockholm. The city goes quiet in a way that makes you want to write long sentences.
Wrote 900 words this morning. Deleted 600. That ratio feels about right.
Reading tonight: more Tranströmer.` },
  { id: "n_t2", f: "f_t_diary", created: 40, vis: "public", body: `
6 December
A friend asked why I keep a public diary. I said it keeps me honest. The truer answer: it keeps me writing.` },
  { id: "n_t3", f: "f_t_books", created: 1500, updated: 52, vis: "public", pin: true, body: `
Sentences I've underlined
> "Always be a poet, even in prose." Baudelaire
> "The world is full of obvious things which nobody by any chance ever observes." Conan Doyle
> "I write to find out what I think." Joan Didion
Collected over two years. Still adding.` },
  { id: "n_t4", f: "f_t_random", created: 160, vis: "public", body: `
On rereading
You never reread the same book. You reread yourself, with a book in front of you.` },

  // ——— Priya
  { id: "n_p1", f: "f_p_links", created: 3000, updated: 4, vis: "public", pin: true, body: `
The best things I've read on the internet
A long-running list. Newest at the bottom.
- Teach Yourself Programming in Ten Years: https://norvig.com/21-days.html
- The Rust Book: https://doc.rust-lang.org/book/
- Choose boring technology: https://boringtechnology.club
- How to ask good questions: https://jvns.ca/blog/good-questions/
- Falsehoods programmers believe about time` },
  { id: "n_p2", f: "f_p_rust", created: 100, updated: 20, vis: "public", body: `
Rust, week 6
[x] Finished the ownership chapter, again
[x] Wrote a tiny CLI that renames photos by date
[ ] Understand lifetimes without drawing diagrams
[ ] Port my markdown parser
The borrow checker is less angry when I'm less clever.` },
  { id: "n_p3", f: "f_p_cook", created: 260, vis: "public", body: `
Dal that actually works
- 1 cup toor dal, rinsed until the water's clear
- Turmeric, salt, pressure cook 4 whistles
- Tadka: ghee, cumin, mustard seeds, garlic, dried chilli
- Finish with lemon and coriander
My mother would say I'm doing it wrong. She's right.` },

  // ——— Marcus
  { id: "n_mb1", f: "f_mb_phil", created: 600, updated: 14, vis: "public", pin: true, body: `
Stoicism, in plain words
1. Notice what's up to you and what isn't.
2. Put your effort in the first, your acceptance in the second.
3. Repeat daily, fail daily, repeat.
I taught teenagers for 12 years. This is the version that worked on them.` },
  { id: "n_mb2", f: "f_mb_books", created: 70, vis: "public", body: `
Reading log: Meditations
Book IV is the one I'd give a friend. Short, sharp, kind.
Favourite line so far: "Very little is needed to make a happy life."` },
  { id: "n_mb3", f: "f_mb_phil", created: 190, vis: "public", body: `
Questions for a slow week
- What would I do if nobody could see it?
- What am I pretending not to know?
- Which of my beliefs did I choose, and which did I inherit?` },
  // ——— More seeded notebooks
  { id: "n_a1", f: "f_a_build", created: 1800, updated: 6, vis: "public", pin: true, body: `
Buildings I'd travel for
- Kimbell Art Museum: the light comes in like it was poured
- Bagsværd Church: a plain shed outside, a cloud inside
- Lina Bo Bardi's SESC Pompéia: a factory turned into a living room for a city
- Kéré's school in Gando: cool air without a single air conditioner
Adding one every time a building changes how I see a room.` },
  { id: "n_a2", f: "f_a_sketch", created: 30, vis: "public", body: `
Why stairs matter
A stair is the only part of a house you use with your whole body. Make the treads deep and people slow down. Make them shallow and they rush. Architecture is mostly deciding how fast people move.` },
  { id: "n_l1", f: "f_l_energy", created: 2600, updated: 10, vis: "public", pin: true, body: `
Things I've changed my mind about in energy
1. I thought storage would be the bottleneck. It's grid connections.
2. I thought heat pumps were a rich-country thing. They're not.
3. I thought people cared about carbon. They care about bills, and that's fine.
A running list. Each one took me about a year.` },
  { id: "n_l2", f: "f_l_charts", created: 52, vis: "public", body: `
The chart I keep coming back to
Solar module prices fell roughly 90% in a decade. Every forecast drew the line flattening. It never flattened.
Lesson: when learning curves meet forecasts, bet on the curve.` },
  { id: "n_k1", f: "f_k_dev", created: 1400, updated: 3, vis: "public", pin: true, body: `
Lighthouse devlog
## Week 31
[x] Fog that actually feels wet
[x] Rewrote the lamp rotation, now it's calm instead of dizzy
[ ] Sound of rain on glass
[ ] Ship a demo before the year ends
Playtesters keep staying at the top just to watch ships. That might be the game.` },
  { id: "n_k2", f: "f_k_design", created: 400, vis: "public", body: `
Small rules for cosy games
- Nothing should punish you for being slow.
- Every system should have a sound.
- Give the player one thing to look after.
- End sessions on a good moment, not a cliffhanger.` },
  { id: "n_c1", f: "f_c_rabbit", created: 900, updated: 20, vis: "public", pin: true, body: `
Rabbit holes, ranked
1. Why medieval monks drew snails fighting knights in the margins
2. The 1904 Vienna phone book and who could afford a phone
3. How railway time zones were negotiated town by town
4. Why so many old recipes say "bake until done"
I add one when I lose an afternoon to it.` },
  { id: "n_c2", f: "f_c_archive", created: 70, vis: "public", body: `
A letter from 1911
Found a letter in the archive where a woman asks her sister to send "the good scissors, not the ones Father uses for wire". A hundred years later, every family still has those two pairs of scissors.` },
  { id: "n_tr1", f: "f_tr_product", created: 1200, updated: 8, vis: "public", pin: true, body: `
Product principles I actually believe
- If the empty state is bad, the product is bad.
- Every setting is a decision you didn't make.
- The fastest way to learn is to watch one person use it without helping.
- Write the announcement before you build the feature.` },
  { id: "n_tr2", f: "f_tr_random", created: 16, vis: "public", body: `
Meetings that should be notes
Status updates. Decisions that were already made. Anything with "quick sync" in the title. Write it down and let people read it when they're ready.` },
  { id: "n_n1", f: "f_n_words", created: 3000, updated: 26, vis: "public", pin: true, body: `
Words that don't travel
- **Tarab**: the feeling of being carried away by music
- **Ya'aburnee**: "you bury me", hoping to die before someone you love
- **Gezellig** (Dutch): cosy, together, warm, and none of those exactly
- **Saudade** (Portuguese): missing something that may never come back
Collecting them for a small book, someday.` },
  { id: "n_n2", f: "f_n_trans", created: 140, vis: "public", body: `
On translating jokes
You can translate a joke's words or its laugh, never both. I usually choose the laugh and apologise in a footnote.` },
  { id: "n_sw1", f: "f_sw_log", created: 1000, updated: 2, vis: "public", pin: true, body: `
Training log, winter block
- Mon: easy 8 km, cold, happy
- Wed: 6 x 800 m, legs heavy after rep 4
- Sat: long run 24 km along the canal
- Sun: rest, stretched, ate everything
Goal: spring half marathon under 1:30.` },
  { id: "n_sw2", f: "f_sw_run", created: 90, vis: "public", body: `
What long runs teach
At kilometre 18 you stop thinking in sentences. Then, around 21, the sentences come back, and they're better.` },
];

export function buildMockState(now = Date.now()): AppState {
  const folders: Folder[] = folderSpecs.map(([id, ownerId, name, visibility], i) => ({
    id,
    ownerId,
    name,
    visibility,
    order: i,
    createdAt: now - 400 * D,
  }));
  const notes: Note[] = noteSpecs.map((s) => {
    const f = folders.find((x) => x.id === s.f)!;
    const createdAt = now - s.created * H;
    const updatedAt = now - (s.updated ?? s.created) * H;
    return {
      id: s.id,
      ownerId: f.ownerId,
      folderId: f.id,
      html: md(s.body),
      visibility: s.vis ?? "private",
      pinned: !!s.pin,
      createdAt,
      updatedAt,
      meaningfulAt: updatedAt,
    };
  });
  return {
    meId: null, // first visit: signed out, sees the sign-in screen
    users: users.map((u) => ({ ...u, joinedAt: now + u.joinedAt })),
    folders,
    notes,
    follows: { users: ["u_daniel", "u_hana", "u_theo"], folders: ["f_s_reading"], notes: ["n_p1"] },
    bookmarks: ["n_mb1"],
    blocked: [],
    reported: [],
    theme: "system",
    sort: "edited",
  };
}

/** Mock "fresh account": the user's notebook starts empty except a default folder. */
export function emptyNotebook(s: AppState): AppState {
  const mine = (o: string) => o === ME_ID;
  return {
    ...s,
    folders: [
      ...s.folders.filter((f) => !mine(f.ownerId)),
      { id: "f_m_notes", ownerId: ME_ID, name: "Notes", visibility: "private", order: 0, createdAt: Date.now() },
    ],
    notes: [
      // An empty first note, open and ready to type in.
      { id: FIRST_NOTE_ID, ownerId: ME_ID, folderId: "f_m_notes", html: "", visibility: "private", pinned: false, createdAt: Date.now(), updatedAt: Date.now(), meaningfulAt: Date.now() },
      ...s.notes.filter((n) => !mine(n.ownerId)),
    ],
    follows: { users: [], folders: [], notes: [] },
    bookmarks: [],
    onboarding: true,
  };
}
