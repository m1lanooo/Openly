import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW);
const FILE = "file://" + process.argv[2];
const OUT = "/home/user/qa/";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const results = [];
const errors = [];
let shotN = 0;
async function run(name, opts, fn) {
  const ctx = await b.newContext({ viewport: opts.vp ?? { width: 1280, height: 820 }, colorScheme: opts.dark ? "dark" : "light", hasTouch: !!opts.mobile });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && errors.push(`[${name}] console: ${m.text()}`));
  await p.goto(FILE);
  await p.waitForTimeout(400);
  const W = (ms = 350) => p.waitForTimeout(ms);
  const state = async () => { await W(400); return p.evaluate(() => JSON.parse(localStorage.getItem("openly-prototype-v2") || "null")); };
  const check = (cond, msg) => results.push(`${cond ? "PASS" : "FAIL"} [${name}] ${msg}`);
  const shot = async (label) => p.screenshot({ path: `${OUT}${String(++shotN).padStart(2, "0")}-${label}.png` });
  try { await fn({ p, W, state, check, shot }); } catch (e) { results.push(`FAIL [${name}] threw: ${e.message.split("\n")[0]}`); await shot("error-" + name.replace(/\W+/g, "_")); }
  await ctx.close();
}
const sample = async (p) => { await p.click("text=Open the sample notebook instead"); await p.waitForTimeout(400); };

await run("onboarding", {}, async ({ p, W, state, check, shot }) => {
  check(await p.isVisible("text=Continue with X"), "first visit shows sign-in");
  await p.click("text=Continue with X"); await W(600);
  const focused = await p.evaluate(() => document.activeElement?.classList.contains("ProseMirror"));
  check(focused, "first note is focused, ready to type");
  await p.keyboard.type("Hello Openly"); await p.keyboard.press("Enter"); await p.keyboard.type("second line");
  await W(700);
  check(await p.isVisible("section >> text=Hello Openly"), "list shows typed title");
  await p.reload(); await W(600);
  check(await p.isVisible("text=Hello Openly"), "note survives reload");
  await p.click("text=Got it"); await W();
  check(!(await p.isVisible("text=Got it")), "hint dismissed");
  await shot("onboarded");
});

await run("empty note cleanup + compose", {}, async ({ p, W, state, check }) => {
  await sample(p);
  const before = (await state()).notes.filter((n) => n.ownerId === "u_milan").length;
  await p.click('[title^="New Note"]'); await W();
  await p.click("text=Groceries"); await W(600);
  const after = (await state()).notes.filter((n) => n.ownerId === "u_milan").length;
  check(before === after, `empty note removed when leaving (before ${before}, after ${after})`);
  await p.click('[title^="New Note"]'); await W();
  await p.keyboard.type("Kept note"); await W(600);
  await p.click("text=Groceries"); await W(600);
  check((await state()).notes.some((n) => n.html.includes("Kept note")), "typed note kept after switching");
});

await run("folders", {}, async ({ p, W, state, check, shot }) => {
  await sample(p);
  await p.click("text=New Folder"); await p.keyboard.type("Ideas with a very long folder name that keeps going"); await p.keyboard.press("Enter"); await W();
  check(await p.isVisible("nav >> text=Ideas with a very long"), "folder created and listed");
  check((await p.textContent("section")).includes("Ideas with"), "new folder selected");
  await p.click('[title^="New Note"]'); await p.keyboard.type("A".repeat(30) + " very long title " + "B".repeat(150)); await W(600);
  await shot("long-title");
  // rename via double click
  await p.dblclick("nav >> text=Ideas with a very long"); await p.keyboard.press("Control+A"); await p.keyboard.type("Ideas"); await p.keyboard.press("Enter"); await W();
  check(await p.isVisible('nav >> text="Ideas"'), "folder renamed");
  // make public via context menu
  await p.click('nav >> text="Ideas"', { button: "right" }); await p.click("text=Make Folder Public…"); await W();
  check(await p.isVisible("text=Anyone on the internet will be able to read"), "public confirmation shown");
  await p.click("role=dialog >> text=Make Public"); await W();
  const st = await state();
  const f = st.folders.find((x) => x.name === "Ideas");
  check(f.visibility === "public", "folder is public");
  check(st.notes.filter((n) => n.folderId === f.id).every((n) => n.visibility === "public"), "existing notes made public");
  // delete folder with notes -> confirm
  await p.click('nav >> text="Ideas"', { button: "right" }); await p.click("text=Delete Folder"); await W();
  check(await p.isVisible("text=will be deleted too"), "delete folder asks to confirm");
  await p.click("role=dialog >> button:has-text('Delete')"); await W();
  check(!(await p.isVisible('nav >> text="Ideas"')), "folder deleted");
  check((await p.textContent("section")).includes("All Notes"), "back to All Notes");
  // reorder: move Notes down
  await p.click("nav >> text=Notes >> nth=1", { button: "right" }).catch(() => {});
});

await run("delete + undo", {}, async ({ p, W, state, check, shot }) => {
  await sample(p);
  await p.click("text=Groceries"); await W();
  await p.click('[title="More"]'); await p.click("text=Delete Note"); await W();
  check(!(await p.isVisible("section >> text=Groceries")), "note deleted");
  check(!(await p.isVisible("text=no longer exists")), "no error after deleting open note");
  await shot("after-delete");
  await p.click("button:has-text('Undo')"); await W();
  check(await p.isVisible("section >> text=Groceries"), "undo restores note");
});

await run("visibility rules + visitor", {}, async ({ p, W, state, check, shot }) => {
  await sample(p);
  await p.click("text=Groceries"); await p.click('[role=switch]'); await W();
  await p.click("role=dialog >> text=Make Public"); await W();
  check((await p.getAttribute('[role=switch]', "aria-checked")) === "true", "one tap on the switch makes a note public");
  await p.click("text=Openly launch plan"); await W();
  await p.click('[title=Settings]'); await p.click("text=Sign out"); await W();
  check(await p.isVisible("text=Continue with X"), "sign out returns to sign-in");
  await p.click("text=Explore notebooks first"); await W();
  await p.fill('input[placeholder="Search people and public notes"]', "launch plan"); await W();
  check(await p.isVisible("text=No public notes match"), "private note not searchable");
  await p.fill('input[placeholder="Search people and public notes"]', ""); 
  await p.click("text=Sofia Marín >> nth=0"); await W();
  check(await p.isVisible("text=Product designer"), "visitor can open a notebook");
  check(!(await p.isVisible("text=Portfolio refresh")), "private notes hidden from visitor");
  await p.click("button:text-is('Follow') >> nth=0"); await W();
  check(await p.isVisible("text=Continue with X"), "follow as visitor asks to sign in");
});

await run("follow flows", {}, async ({ p, W, state, check, shot }) => {
  await sample(p);
  await p.click("nav >> text=Explore"); await W();
  await p.click("text=Kenji Mori >> nth=0"); await W();
  await p.click("button:text-is('Follow') >> nth=0"); await W();
  await p.click("text=Lighthouse devlog >> nth=0"); await W();
  await p.click("button:has-text('Follow note')"); await W();
  await p.click("nav >> text=Following"); await W();
  check(await p.isVisible("text=Lighthouse devlog"), "followed person's notes in Following");
  await p.click("text=Lighthouse devlog >> nth=0"); await W();
  check(await p.isVisible("h1:has-text('Lighthouse devlog')"), "clicking update opens note in author's notebook");
  await p.click("nav >> text=Following"); await W();
  const manage = p.locator("text=What you follow");
  check(await manage.isVisible(), "follow management visible");
  await shot("following");
  // block
  await p.click("nav >> text=Explore"); await p.click("text=Kenji Mori >> nth=0"); await W();
  await p.click('[aria-label="More"]'); await p.click("text=Block"); await W();
  await p.click("nav >> text=Following"); await W();
  check(!(await p.isVisible("text=Lighthouse devlog")), "blocked person's notes leave Following");
});

await run("search + explore + import", {}, async ({ p, W, state, check, shot }) => {
  await sample(p);
  await p.fill('input[placeholder="Search"]', "milk"); await W();
  check(await p.isVisible("section >> text=Groceries"), "list search finds note");
  await p.click("nav >> text=Random thoughts"); await W();
  check((await p.inputValue('input[placeholder="Search"]')) === "", "search clears when switching folder");
  await p.click("nav >> text=Explore"); await p.click("button:has-text('Climate')"); await W();
  check(await p.isVisible("text=Things I've changed my mind about in energy"), "topic finds notes");
  await p.click('[title="Import notes"]'); await p.fill("textarea", "Imported one\nbody\n\n===\n\n# Imported two\n- a"); await p.click("button:has-text('Import 2')"); await W();
  check(await p.isVisible("nav >> text=Imported"), "import creates folder");
  check(await p.isVisible("section >> text=Imported two"), "imported notes listed");
  await p.click('[title=Share]'); await W();
  check(await p.isVisible("text=This note is private. Make it public"), "share on a private note offers to make it public");
  await p.click("role=dialog >> [role=switch]"); await p.click("role=dialog >> text=Make Public"); await W();
  check(await p.isVisible("text=Copy link"), "after making public, share card and link appear");
});

await run("mobile", { vp: { width: 390, height: 844 }, dark: true, mobile: true }, async ({ p, W, state, check, shot }) => {
  await p.click("text=Continue with X"); await W(600);
  check(await p.isVisible("text=Got it"), "mobile lands in first note");
  await p.keyboard.type("Phone note"); await W(500);
  await p.click("button:has-text('Notes')"); await W();
  check(await p.isVisible("text=Phone note"), "back to list shows note");
  await shot("m-list");
  await p.click("button:has-text('Folders')"); await W();
  await p.click('[aria-label="Notes options"]'); await W();
  check(await p.isVisible("text=Rename Folder"), "folder options reachable on phone");
  await shot("m-folder-menu");
  await p.keyboard.press("Escape");
  await p.click("text=Phone note >> nth=0").catch(() => {});
  await p.click("nav >> text=All Notes").catch(() => {}); await W();
  await p.click("text=Phone note"); await W();
  await p.click('[title="More"]'); await p.click("text=Delete Note"); await W();
  check(await p.isVisible("text=0 notes") || await p.isVisible("text=Your notebook is empty"), "after delete on phone, list is shown");
  await shot("m-after-delete");
  await p.click("text=Explore"); await W();
  await p.click("text=Theo Lindqvist >> nth=0"); await W();
  await shot("m-visit");
  await p.click("text=Sentences I've underlined"); await W();
  await shot("m-read");
});

await run("narrow layout shows others", { vp: { width: 740, height: 900 } }, async ({ p, W, check, shot }) => {
  await p.click("text=Continue with X"); await W(500);
  await p.keyboard.type("test"); await W(500);
  await p.click("button:has-text('Notes')"); await W();
  check(await p.isVisible("text=Notebooks to follow"), "notes screen suggests notebooks at narrow width");
  await p.getByRole("button", { name: "Follow", exact: true }).first().click(); await W();
  check(await p.isVisible("text=Recently updated"), "notes screen shows recently updated at narrow width");
  await shot("narrow-list");
  await p.locator("section button:has-text('ago')").first().click(); await W();
  check(await p.isVisible("text=Follow note"), "tapping an update opens it");
});

await run("dark desktop dialogs", { dark: true }, async ({ p, W, shot }) => {
  await sample(p);
  await p.click('[title=Share]'); await W(); await shot("d-share"); await p.keyboard.press("Escape");
  await p.click('[title=Settings]'); await W(); await shot("d-settings"); await p.keyboard.press("Escape");
  await p.click('[title="Import notes"]'); await W(); await shot("d-import");
});

await run("see others sooner", {}, async ({ p, W, check, shot }) => {
  await p.click("text=Continue with X"); await W(500);
  check(await p.isVisible("text=Notebooks to follow"), "new user sees notebooks to follow in sidebar");
  await p.getByRole("button", { name: "Follow", exact: true }).first().click(); await W();
  check(await p.isVisible("text=Recently updated"), "following someone fills Recently updated");
  check(await p.isVisible("text=More to follow"), "keeps suggesting until a few follows");
  check(await p.isVisible('[aria-label="New updates"]'), "quiet dot on Following");
  await p.locator("nav button:has-text('ago')").first().click(); await W();
  check(await p.isVisible("text=Follow note"), "recent item opens the note read-only in the author's notebook");
  await p.click("nav >> text=See all"); await W();
  await p.click("nav >> text=My Notes"); await W();
  check(!(await p.isVisible('[aria-label="New updates"]')), "dot clears after opening Following");
  await p.click("nav >> text=Following"); await W();
  await shot("following-after-follow");
});

console.log(results.join("\n"));
console.log("ERRORS:", errors.length ? errors.join("\n") : "none");
await b.close();
