

var fs = require('fs');
var path = require('path');
var vm = require('vm');

// ------------------------------------------------------------
// 1) test runner => display test cases
// ------------------------------------------------------------
var tests = [];
var currentLog = [];

function test(id, scenario, fn) {
    tests.push({ id: id, scenario: scenario, fn: fn });
}

function show(value) {
    var text = JSON.stringify(value);
    if (text === undefined) {
        text = String(value);
    }
    if (text.length > 90) {
        text = text.slice(0, 87) + '...';
    }
    return text;
}

//compare actual by expected
function assertEqual(actual, expected, label) {
    currentLog.push(label + ' => ' + show(actual));
    if (actual !== expected) {
        throw new Error(label + ': expected ' + show(expected) + ' but got ' + show(actual));
    }
}

//check part of text
function assertContains(text, part, label) {
    var found = String(text).indexOf(part) !== -1;
    currentLog.push(label + ' contains ' + show(part) + ' => ' + found);
    if (!found) {
        throw new Error(label + ': expected to contain ' + show(part) + ' but got ' + show(String(text)));
    }
}

//part not in text
function assertNotContains(text, part, label) {
    var found = String(text).indexOf(part) !== -1;
    currentLog.push(label + ' does not contain ' + show(part) + ' => ' + !found);
    if (found) {
        throw new Error(label + ': should NOT contain ' + show(part));
    }
}

//say ehat type of test by id ut=>  unit test
function levelOf(id) {
    if (id.indexOf('UT') === 0) { return 'Unit'; }
    if (id.indexOf('IT') === 0) { return 'Integration'; }
    return 'System';
}

//run all  test cases (pass or fail)
async function run() {
    var green = '\x1b[32m';
    var red = '\x1b[31m';
    var reset = '\x1b[0m';
    var results = [];

    console.log('');
    console.log('===== SkillSwap test run =====');
    console.log('');

    for (var i = 0; i < tests.length; i++) {
        var t = tests[i];
        currentLog = [];
        var status = 'Pass';
        var error = '';
        try {
            await t.fn();
        } catch (e) {
            status = 'Fail';
            error = e.message;
        }
        results.push({
            id: t.id,
            level: levelOf(t.id),
            scenario: t.scenario,
            status: status,
            actual: currentLog.join(' | '),
            error: error
        });

        if (status === 'Pass') {
            console.log(green + 'PASS' + reset + '  ' + t.id + '  ' + t.scenario);
        } else {
            console.log(red + 'FAIL' + reset + '  ' + t.id + '  ' + t.scenario);
            console.log('        -> ' + error);
        }
    }

    // ملخص لكل مستوى
    var levels = ['Unit', 'Integration', 'System'];
    var all = { total: 0, passed: 0, failed: 0 };
    console.log('');
    console.log('Level          Total  Passed  Failed');
    for (var l = 0; l < levels.length; l++) {
        var total = 0;
        var passed = 0;
        for (var r = 0; r < results.length; r++) {
            if (results[r].level === levels[l]) {
                total++;
                if (results[r].status === 'Pass') { passed++; }
            }
        }
        all.total += total;
        all.passed += passed;
        all.failed += total - passed;
        console.log((levels[l] + '            ').slice(0, 14) + ' ' + total + '      ' + passed + '       ' + (total - passed));
    }
    console.log('Overall        ' + all.total + '     ' + all.passed + '      ' + all.failed);
    console.log('');
    if (all.failed === 0) {
        console.log(green + 'ALL TESTS PASSED (' + all.passed + '/' + all.total + ')' + reset);
    } else {
        console.log(red + all.failed + ' TEST(S) FAILED' + reset);
    }

    //save result in json file
    fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(results, null, 2));
    process.exitCode = all.failed === 0 ? 0 : 1;
}

// ------------------------------------------------------------
// 2) DOM 
// ------------------------------------------------------------
//html element
function makeElement(id) {
    var classes = {};
    var texts = { value: '', textContent: '', innerHTML: '' };
    var element = {
        id: id,
        checked: false,
        selectedIndex: 0,
        style: {},
        setAttribute: function () {},
        reset: function () {},
        //deal with css classes
        classList: {
            add: function (c) { classes[c] = true; },
            remove: function (c) { delete classes[c]; },
            contains: function (c) { return classes[c] === true; }
        }
    };
    var names = ['value', 'textContent', 'innerHTML'];
    for (var i = 0; i < names.length; i++) {
        (function (name) {
            Object.defineProperty(element, name, {
                get: function () { return texts[name]; },
                set: function (v) { texts[name] = String(v); }
            });
        })(names[i]);
    }
    return element;
}

//make program wait until some functions do its work
function settle() {
    return new Promise(function (resolve) {
        setImmediate(resolve);
    });
}

// ------------------------------------------------------------
// 3) Backend
// ------------------------------------------------------------
function createBackend() {
    var db = {
        users: [
            { id: 1, name: 'Admin', email: 'admin@skillswap.test', password: 'admin123', role: 'admin', bio: '', teach: [], learn: [] },
            { id: 2, name: 'Sara Ali', email: 'sara@test.com', password: '123456', role: 'user', bio: 'English teacher',
                teach: [{ name: 'English', category: 'لغات', level: 'advanced' }],
                learn: [{ name: 'JavaScript', category: 'برمجة', level: 'beginner' }] },
                { id: 3, name: 'Omar Hassan', email: 'omar@test.com', password: '123456', role: 'user', bio: 'Designer',
                teach: [{ name: 'Photoshop', category: 'تصميم', level: 'intermediate' }],
                learn: [] }
            ],
            posts: [
                { id: 1, userId: 2, type: 'teach', skill: 'English', category: 'لغات', level: 'advanced',
                text: 'I can teach English conversation', likes: [], createdAt: '2026-12-01' }
            ],
        requests: [],
        sessions: [],
        reviews: [],
        notifications: [],
        categories: [{ id: 1, name: 'برمجة' }, { id: 2, name: 'لغات' }, { id: 3, name: 'تصميم' }]
    };
    var nextId = { user: 10, post: 10, request: 1, session: 1, review: 1, notif: 1 };
    var log = [];

    //return expected frontend output
    function reply(status, payload) {
        return { status: status, payload: payload };
    }

    function fail(status, message) {
        return reply(status, { error: { message: message } });
    }

    function publicUser(u) {
        return { id: u.id, name: u.name, email: u.email, role: u.role, bio: u.bio, teach: u.teach, learn: u.learn };
    }

    //auth
    function userByToken(token) {
        if (!token) { return null; }
        for (var i = 0; i < db.users.length; i++) {
            if ('tok-' + db.users[i].id === token) { return db.users[i]; }
        }
        return null;
    }

    function findById(list, id) {
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) { return list[i]; }
        }
        return null;
    }

    function notify(userId, message) {
        db.notifications.push({ id: nextId.notif++, userId: userId, message: message, isRead: false, createdAt: '2026-12-08' });
    }

    //data that web should know
    function bootstrap(me) {
        var users = [];
        for (var i = 0; i < db.users.length; i++) {
            users.push(publicUser(db.users[i]));
        }
        var requests = [];
        var sessions = [];
        var notifications = [];
        if (me) {
            for (var r = 0; r < db.requests.length; r++) {
                var q = db.requests[r];
                if (me.role === 'admin' || q.senderId === me.id || q.receiverId === me.id) { requests.push(q); }
            }
            for (var s = 0; s < db.sessions.length; s++) {
                var req = findById(db.requests, db.sessions[s].requestId);
                if (req && (me.role === 'admin' || req.senderId === me.id || req.receiverId === me.id)) { sessions.push(db.sessions[s]); }
            }
            for (var n = 0; n < db.notifications.length; n++) {
                if (db.notifications[n].userId === me.id) { notifications.push(db.notifications[n]); }
            }
        }
        return {
            currentUser: me ? publicUser(me) : null,
            users: users,
            posts: db.posts,
            requests: requests,
            sessions: sessions,
            reviews: db.reviews,
            notifications: notifications,
            categories: db.categories,
            stats: { users: db.users.length, skills: 0, posts: db.posts.length, requests: db.requests.length, sessions: db.sessions.length }
        };
    }

    //method => http request
    //urlpath => endpoint
    //body=> data in front
    //token => user token
    function handle(method, urlPath, body, token) {
        log.push(method + ' ' + urlPath);
        var me = userByToken(token);
        var m;

        if (method === 'GET' && urlPath === '/bootstrap') {
            if (token && !me) { return fail(401, 'انتهت الجلسة'); }
            return reply(200, bootstrap(me));
        }

        if (method === 'POST' && urlPath === '/auth/register') {
            for (var i = 0; i < db.users.length; i++) {
                if (db.users[i].email === body.email) { return fail(409, 'البريد مسجل بالفعل'); }
            }
            var created = { id: nextId.user++, name: body.name, email: body.email, password: body.password, role: 'user', bio: '', teach: [], learn: [] };
            db.users.push(created);
            return reply(201, { token: 'tok-' + created.id, user: publicUser(created) });
        }

        if (method === 'POST' && urlPath === '/auth/login') {
            for (var k = 0; k < db.users.length; k++) {
                if (db.users[k].email === body.email && db.users[k].password === body.password) {
                    return reply(200, { token: 'tok-' + db.users[k].id, user: publicUser(db.users[k]) });
                }
            }
            return fail(401, 'البريد أو كلمة المرور غلط');
        }

        // كل الـ routes اللي تحت محتاجة مستخدم مسجّل
        if (!me) { return fail(401, 'سجّل دخولك الأول'); }

        if (method === 'POST' && urlPath === '/users/me/skills') {
            var list = body.type === 'learn' ? me.learn : me.teach;
            list.push(body.skill);
            return reply(201, body.skill);
        }

        if (method === 'POST' && urlPath === '/posts') {
            var post = { id: nextId.post++, userId: me.id, type: body.type, skill: body.skill, category: body.category,
                        level: body.level, text: body.text, likes: [], createdAt: '2026-12-08' };
            db.posts.push(post);
            if (body.addSkill) {
                var target = body.type === 'learn' ? me.learn : me.teach;
                target.push({ name: body.skill, category: body.category, level: body.level });
            }
            return reply(201, post);
        }

        m = urlPath.match(/^\/posts\/(\d+)\/like$/);
        if (method === 'POST' && m) {
            var p = findById(db.posts, Number(m[1]));
            if (!p) { return fail(404, 'البوست مش موجود'); }
            var at = p.likes.indexOf(me.id);
            if (at === -1) { p.likes.push(me.id); } else { p.likes.splice(at, 1); }
            return reply(200, p);
        }

        if (method === 'POST' && urlPath === '/requests') {
            var receiver = findById(db.users, body.receiverId);
            if (!receiver) { return fail(404, 'المستخدم مش موجود'); }
            if (receiver.id === me.id) { return fail(400, 'مينفعش تبعت طلب لنفسك'); }
            var request = { id: nextId.request++, senderId: me.id, receiverId: receiver.id, offeredSkill: body.offeredSkill,
                            requestedSkill: body.requestedSkill, status: 'pending', createdAt: '2026-12-08' };
            db.requests.push(request);
            notify(receiver.id, me.name + ' بعتلك طلب تبادل');
            return reply(201, request);
        }

        m = urlPath.match(/^\/requests\/(\d+)$/);
        if (method === 'PATCH' && m) {
            var rq = findById(db.requests, Number(m[1]));
            if (!rq) { return fail(404, 'الطلب مش موجود'); }
            if (body.status === 'cancelled' && rq.senderId === me.id && rq.status === 'pending') {
                rq.status = 'cancelled';
            } else if ((body.status === 'accepted' || body.status === 'rejected') && rq.receiverId === me.id && rq.status === 'pending') {
                rq.status = body.status;
                notify(rq.senderId, me.name + ' رد على طلبك');
            } else {
                return fail(403, 'مش مسموح');
            }
            return reply(200, rq);
        }

        if (method === 'POST' && urlPath === '/sessions') {
            var rq2 = findById(db.requests, body.requestId);
            if (!rq2 || rq2.status !== 'accepted') { return fail(400, 'الطلب لازم يكون مقبول'); }
            if (rq2.senderId !== me.id && rq2.receiverId !== me.id) { return fail(403, 'مش مسموح'); }
            var session = { id: nextId.session++, requestId: rq2.id, date: body.date, time: body.time, status: 'scheduled' };
            db.sessions.push(session);
            return reply(201, session);
        }

        m = urlPath.match(/^\/sessions\/(\d+)$/);
        if (method === 'PATCH' && m) {
            var se = findById(db.sessions, Number(m[1]));
            if (!se) { return fail(404, 'الجلسة مش موجودة'); }
            se.status = body.status;
            return reply(200, se);
        }

        if (method === 'POST' && urlPath === '/reviews') {
            var s2 = findById(db.sessions, body.sessionId);
            if (!s2 || s2.status !== 'completed') { return fail(400, 'الجلسة لازم تكون مكتملة'); }
            var rq3 = findById(db.requests, s2.requestId);
            var other = rq3.senderId === me.id ? rq3.receiverId : rq3.senderId;
            db.reviews.push({ id: nextId.review++, sessionId: s2.id, reviewerId: me.id, revieweeId: other, rating: body.rating, comment: body.comment });
            return reply(201, {});
        }

        m = urlPath.match(/^\/admin\/users\/(\d+)$/);
        if (method === 'DELETE' && m) {
            if (me.role !== 'admin') { return fail(403, 'للأدمن بس'); }
            var id = Number(m[1]);
            db.users = db.users.filter(function (u) { return u.id !== id; });
            db.posts = db.posts.filter(function (p2) { return p2.userId !== id; });
            db.requests = db.requests.filter(function (r2) { return r2.senderId !== id && r2.receiverId !== id; });
            return reply(200, {});
        }

        return fail(404, 'Route not found: ' + method + ' ' + urlPath);
    }

    return { db: db, log: log, handle: handle };
}

function countCalls(backend, text) {
    var count = 0;
    for (var i = 0; i < backend.log.length; i++) {
        if (backend.log[i] === text) { count++; }
    }
    return count;
}

// ------------------------------------------------------------
// options.token      : توكن قديم محفوظ في localStorage قبل تشغيل الموقع
// options.brokenStorage : localStorage بيرمي error
// ------------------------------------------------------------
async function createApp(backend, options) {
    options = options || {};
    var elements = {};
    var storage = {};
    if (options.token) {
        storage.ss_token = options.token;
    }

    function el(id) {
        if (!elements[id]) {
            elements[id] = makeElement(id);
        }
        return elements[id];
    }

    var fakeLocalStorage = {
        getItem: function (key) { return storage.hasOwnProperty(key) ? storage[key] : null; },
        setItem: function (key, value) { storage[key] = String(value); },
        removeItem: function (key) { delete storage[key]; }
    };

    var fakeFetch = function (url, opts) {
        return new Promise(function (resolve) {
            var body;
            if (opts.body) { body = JSON.parse(opts.body); }
            var auth = opts.headers && opts.headers.Authorization;
            var token = auth ? auth.replace('Bearer ', '') : null;
            var result = backend.handle(opts.method, url.replace('/api', ''), body, token);
            resolve({
                status: result.status,
                ok: result.status >= 200 && result.status < 300,
                json: function () { return Promise.resolve(result.payload); }
            });
        });
    };

    var modalInstance = { show: function () {}, hide: function () {} };

    var sandbox = {
        console: console,
        document: {
            getElementById: el,
            getElementsByClassName: function () { return []; }
        },
        window: { scrollTo: function () {} },
        localStorage: fakeLocalStorage,
        fetch: fakeFetch,
        setTimeout: function () { return 0; },
        bootstrap: {
            Modal: {
                getOrCreateInstance: function () { return modalInstance; },
                getInstance: function () { return modalInstance; }
            }
        }
    };

    var context = vm.createContext(sandbox);
    var code = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
    vm.runInContext(code, context, { filename: 'index.js' });
    await settle();

    return { ctx: context, el: el, storage: storage, backend: backend, settle: settle };
}

module.exports = {
    test: test,
    run: run,
    assertEqual: assertEqual,
    assertContains: assertContains,
    assertNotContains: assertNotContains,
    createBackend: createBackend,
    createApp: createApp,
    countCalls: countCalls
};
