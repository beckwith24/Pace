/* Pace offline support. The page is fetched fresh when there's signal and served
   from the saved copy when there isn't, so an old version never sticks.
   Calls to Intervals.icu are never touched or stored here. */
const SHELL = 'pace-shell-b367400e877d', PHOTOS = 'pace-photos-v1', FONTS = 'pace-fonts-v1';
const PHOTO_LIST = ["./img/ex/All_Fours_Quad_Stretch/0.jpg", "./img/ex/All_Fours_Quad_Stretch/1.jpg", "./img/ex/Arnold_Dumbbell_Press/0.jpg", "./img/ex/Arnold_Dumbbell_Press/1.jpg", "./img/ex/Bent_Over_Two-Dumbbell_Row/0.jpg", "./img/ex/Bent_Over_Two-Dumbbell_Row/1.jpg", "./img/ex/Butt_Lift_Bridge/0.jpg", "./img/ex/Butt_Lift_Bridge/1.jpg", "./img/ex/Cat_Stretch/0.jpg", "./img/ex/Cat_Stretch/1.jpg", "./img/ex/Childs_Pose/0.jpg", "./img/ex/Childs_Pose/1.jpg", "./img/ex/Dead_Bug/0.jpg", "./img/ex/Dead_Bug/1.jpg", "./img/ex/Dumbbell_Bicep_Curl/0.jpg", "./img/ex/Dumbbell_Bicep_Curl/1.jpg", "./img/ex/Dumbbell_Floor_Press/0.jpg", "./img/ex/Dumbbell_Floor_Press/1.jpg", "./img/ex/Dumbbell_Lunges/0.jpg", "./img/ex/Dumbbell_Lunges/1.jpg", "./img/ex/Dumbbell_Rear_Lunge/0.jpg", "./img/ex/Dumbbell_Rear_Lunge/1.jpg", "./img/ex/Dumbbell_Shoulder_Press/0.jpg", "./img/ex/Dumbbell_Shoulder_Press/1.jpg", "./img/ex/Dumbbell_Shrug/0.jpg", "./img/ex/Dumbbell_Shrug/1.jpg", "./img/ex/Dumbbell_Squat/0.jpg", "./img/ex/Dumbbell_Squat/1.jpg", "./img/ex/Dumbbell_Step_Ups/0.jpg", "./img/ex/Dumbbell_Step_Ups/1.jpg", "./img/ex/Farmers_Walk/0.jpg", "./img/ex/Farmers_Walk/1.jpg", "./img/ex/Goblet_Squat/0.jpg", "./img/ex/Goblet_Squat/1.jpg", "./img/ex/Hammer_Curls/0.jpg", "./img/ex/Hammer_Curls/1.jpg", "./img/ex/Hamstring_Stretch/0.jpg", "./img/ex/Hamstring_Stretch/1.jpg", "./img/ex/Incline_Push-Up/0.jpg", "./img/ex/Incline_Push-Up/1.jpg", "./img/ex/Kettlebell_Thruster/0.jpg", "./img/ex/Kettlebell_Thruster/1.jpg", "./img/ex/Kneeling_Hip_Flexor/0.jpg", "./img/ex/Kneeling_Hip_Flexor/1.jpg", "./img/ex/Lying_Glute/0.jpg", "./img/ex/Lying_Glute/1.jpg", "./img/ex/Mountain_Climbers/0.jpg", "./img/ex/Mountain_Climbers/1.jpg", "./img/ex/One-Arm_Dumbbell_Row/0.jpg", "./img/ex/One-Arm_Dumbbell_Row/1.jpg", "./img/ex/One-Arm_Kettlebell_Swings/0.jpg", "./img/ex/One-Arm_Kettlebell_Swings/1.jpg", "./img/ex/Plank/0.jpg", "./img/ex/Plank/1.jpg", "./img/ex/Pushups/0.jpg", "./img/ex/Pushups/1.jpg", "./img/ex/Reverse_Flyes/0.jpg", "./img/ex/Reverse_Flyes/1.jpg", "./img/ex/Rowing_Stationary/0.jpg", "./img/ex/Rowing_Stationary/1.jpg", "./img/ex/Russian_Twist/0.jpg", "./img/ex/Russian_Twist/1.jpg", "./img/ex/Side_Bridge/0.jpg", "./img/ex/Side_Bridge/1.jpg", "./img/ex/Side_Lateral_Raise/0.jpg", "./img/ex/Side_Lateral_Raise/1.jpg", "./img/ex/Single_Leg_Glute_Bridge/0.jpg", "./img/ex/Single_Leg_Glute_Bridge/1.jpg", "./img/ex/Sled_Push/0.jpg", "./img/ex/Sled_Push/1.jpg", "./img/ex/Sled_Row/0.jpg", "./img/ex/Sled_Row/1.jpg", "./img/ex/Split_Squat_with_Dumbbells/0.jpg", "./img/ex/Split_Squat_with_Dumbbells/1.jpg", "./img/ex/Standing_Dumbbell_Calf_Raise/0.jpg", "./img/ex/Standing_Dumbbell_Calf_Raise/1.jpg", "./img/ex/Standing_Dumbbell_Press/0.jpg", "./img/ex/Standing_Dumbbell_Press/1.jpg", "./img/ex/Standing_Gastrocnemius_Calf_Stretch/0.jpg", "./img/ex/Standing_Gastrocnemius_Calf_Stretch/1.jpg", "./img/ex/Standing_Long_Jump/0.jpg", "./img/ex/Standing_Long_Jump/1.jpg", "./img/ex/Stiff-Legged_Dumbbell_Deadlift/0.jpg", "./img/ex/Stiff-Legged_Dumbbell_Deadlift/1.jpg", "./img/ex/Straight-Arm_Dumbbell_Pullover/0.jpg", "./img/ex/Straight-Arm_Dumbbell_Pullover/1.jpg", "./img/ex/Superman/0.jpg", "./img/ex/Superman/1.jpg", "./img/ex/Tricep_Dumbbell_Kickback/0.jpg", "./img/ex/Tricep_Dumbbell_Kickback/1.jpg"];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.put('./index.html', await fetch('./index.html', { cache: 'no-cache' }));
    await c.add('./lib/exercises.json').catch(() => {});
    self.skipWaiting();
    // Photos for the plan's own moves; only the missing ones, and a failure here never blocks the app.
    const p = await caches.open(PHOTOS);
    const have = new Set((await p.keys()).map(r => new URL(r.url).pathname));
    await Promise.allSettled(PHOTO_LIST.filter(u => !have.has(new URL(u, self.registration.scope).pathname)).map(u => p.add(u)));
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pace-') && ![SHELL, PHOTOS, FONTS].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function page() {
  const c = await caches.open(SHELL), saved = await c.match('./index.html');
  const live = fetch('./index.html', { cache: 'no-cache' }).then(r => { if (r.ok) c.put('./index.html', r.clone()); return r; });
  if (!saved) return live;
  const slow = new Promise(ok => setTimeout(() => ok(saved), 3500)); // weak signal: open the saved copy
  live.catch(() => {});
  return Promise.race([live.then(r => (r.ok ? r : saved)).catch(() => saved), slow]);
}
async function cacheFirst(name, req) {
  const c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url), scope = new URL(self.registration.scope);
  if (u.origin === scope.origin && u.pathname.startsWith(scope.pathname)) {
    const path = u.pathname.slice(scope.pathname.length);
    if (req.mode === 'navigate' && (path === '' || path === 'index.html')) e.respondWith(page());
    else if (path.startsWith('img/')) e.respondWith(cacheFirst(PHOTOS, req));
    else if (path.startsWith('lib/')) e.respondWith(cacheFirst(SHELL, req));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') e.respondWith(cacheFirst(FONTS, req));
});
