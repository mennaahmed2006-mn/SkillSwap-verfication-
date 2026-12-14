
var h = require('./test-helpers.js');
var test = h.test;
var assertEqual = h.assertEqual;
var assertContains = h.assertContains;
var assertNotContains = h.assertNotContains;
var createApp = h.createApp;
var createBackend = h.createBackend;
var countCalls = h.countCalls;

// UT-01 => auth (write post save website from hack)
test('UT-01', 'esc() escapes HTML special characters (FR-10)', async function () {
    var app = await createApp(createBackend());
    var a = app.ctx;

    assertEqual(
        a.esc('<script>alert("x")</script>'),
        '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
        'esc of a script tag'
    );
    assertEqual(a.esc("Tom & Jerry's"), 'Tom &amp; Jerry&#39;s', 'esc of & and apostrophe');
    assertEqual(a.esc('plain text'), 'plain text', 'esc of normal text');
});

// UT-02 
test('UT-02', 'levelText() translates level codes to Arabic labels', async function () {
    var app = await createApp(createBackend());
    var a = app.ctx;

    assertEqual(a.levelText('beginner'), 'مبتدئ', "levelText('beginner')");
    assertEqual(a.levelText('intermediate'), 'متوسط', "levelText('intermediate')");
    assertEqual(a.levelText('advanced'), 'متقدم', "levelText('advanced')");
});

// UT-03
test('UT-03', 'statusBadge() returns the right badge for each status', async function () {
    var app = await createApp(createBackend());
    var a = app.ctx;

    assertContains(a.statusBadge('pending'), 'قيد الانتظار', "statusBadge('pending')");
    assertContains(a.statusBadge('accepted'), 'bg-success', "statusBadge('accepted')");
    assertContains(a.statusBadge('rejected'), 'bg-danger', "statusBadge('rejected')");
    assertContains(a.statusBadge('xyz'), 'xyz', "statusBadge('xyz') unknown status");
    assertContains(a.statusBadge('xyz'), 'bg-secondary', "statusBadge('xyz') gray badge");
});

// UT-04
test('UT-04', 'getRating() returns the average rating with one decimal (FR-09)', async function () {
    var app = await createApp(createBackend());
    var a = app.ctx;

    a.saveData(a.KEY_REVIEWS, [
        { revieweeId: 2, rating: 5 },
        { revieweeId: 2, rating: 4 },
        { revieweeId: 3, rating: 1 }
    ]);
    assertEqual(a.getRating(2), '4.5', 'getRating(2) with ratings 5 and 4');
    assertEqual(a.getRating(3), '1.0', 'getRating(3) with rating 1');
});

// UT-05
test('UT-05', 'getRating() returns 0 for a user with no reviews (negative case)', async function () {
    var app = await createApp(createBackend());
    var a = app.ctx;

    a.saveData(a.KEY_REVIEWS, []);
    assertEqual(a.getRating(99), 0, 'getRating(99) with no reviews');
});

// UT-06
test('UT-06', 'skillPills() limits pills and shows +N; empty list shows a dash', async function () {
    var app = await createApp(createBackend());
    var a = app.ctx;

    var list = [{ name: 'S1' }, { name: 'S2' }, { name: 'S3' }, { name: 'S4' }, { name: 'S5' }];
    var html = a.skillPills(list, '', 3);
    assertContains(html, 'S1', 'pills with max=3 (first skill)');
    assertContains(html, 'S2', 'pills with max=3 (second skill)');
    assertContains(html, 'S3', 'pills with max=3 (third skill)');
    assertNotContains(html, 'S4', 'pills with max=3 (fourth skill hidden)');
    assertContains(html, '+2', 'pills with max=3 (remaining counter)');
    assertContains(a.skillPills([], '', 0), '—', 'empty list');
});

// UT-07
test('UT-07', 'register() rejects empty fields and does not call the API (FR-01)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);

    app.el('regName').value = '';
    app.el('regEmail').value = '';
    app.el('regPassword').value = '';
    await app.ctx.register();

    assertContains(app.el('msgBox').innerHTML, 'من فضلك املأ كل الحقول', 'message box');
    assertEqual(countCalls(backend, 'POST /auth/register'), 0, 'number of register API calls');
});

// UT-08
test('UT-08', 'register() rejects a password shorter than 6 characters (FR-01)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);

    app.el('regName').value = 'Ahmed';
    app.el('regEmail').value = 'ahmed@test.com';
    app.el('regPassword').value = '12345';
    await app.ctx.register();

    assertContains(app.el('msgBox').innerHTML, '6 أحرف على الأقل', 'message box');
    assertEqual(countCalls(backend, 'POST /auth/register'), 0, 'number of register API calls');
});

// UT-09
test('UT-09', 'findUser() / userName() handle an unknown user id (negative case)', async function () {
    var app = await createApp(createBackend());
    var a = app.ctx;

    assertEqual(a.findUser(2).name, 'Sara Ali', 'findUser(2).name');
    assertEqual(a.findUser(999), null, 'findUser(999)');
    assertEqual(a.userName(999), 'مستخدم محذوف', 'userName(999)');
});

// UT-10
test('UT-10', 'apiRequest() throws an Error with status and server message on failure', async function () {
    var app = await createApp(createBackend());
    var caught = null;

    try {
        await app.ctx.apiRequest('/auth/login', 'POST', { email: 'nobody@test.com', password: 'wrong' });
    } catch (e) {
        caught = e;
    }

    assertEqual(caught !== null, true, 'an error was thrown');
    assertEqual(caught.status, 401, 'error.status');
    assertEqual(caught.message, 'البريد أو كلمة المرور غلط', 'error.message');
});

// UT-11
test('UT-11', 'publishPost() rejects an empty skill name or empty text and does not call the API (FR-06)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);

    app.el('postSkill').value = '';
    app.el('postText').value = 'Some details';
    await app.ctx.publishPost();
    assertContains(app.el('msgBox').innerHTML, 'اكتب اسم المهارة الأول', 'message box (empty skill)');

    app.el('postSkill').value = 'Python';
    app.el('postText').value = '';
    await app.ctx.publishPost();
    assertContains(app.el('msgBox').innerHTML, 'اكتب تفاصيل البوست', 'message box (empty text)');
    assertEqual(countCalls(backend, 'POST /posts'), 0, 'number of publish API calls');
});

// UT-12
test('UT-12', 'submitSession() rejects a past date and does not call the API (FR-08)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);

    app.el('sessRequestId').value = '1';
    app.el('sessDate').value = '2000-01-01';
    app.el('sessTime').value = '10:00';
    await app.ctx.submitSession();

    assertContains(app.el('msgBox').innerHTML, 'مينفعش تختار تاريخ قديم', 'message box');
    assertEqual(countCalls(backend, 'POST /sessions'), 0, 'number of session API calls');
});

// بيرجّع تاريخ النهارده (أو بكره) بتوقيت الجهاز بصيغة YYYY-MM-DD
function localDate(plusDays) {
    var d = new Date();
    d.setDate(d.getDate() + plusDays);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

//one defect
// UT-13
test('UT-13', 'submitSession() rejects today with a time that has already passed (FR-08)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    await app.ctx.doLogin('sara@test.com', '123456', 'user');

    app.el('sessRequestId').value = '1';
    app.el('sessDate').value = localDate(0);
    app.el('sessTime').value = '00:00';
    await app.ctx.submitSession();

    assertEqual(countCalls(backend, 'POST /sessions'), 0, 'number of session API calls');
    assertContains(app.el('msgBox').innerHTML, 'مينفعش تختار تاريخ قديم', 'message box');
});

// UT-14
test('UT-14', 'submitSession() accepts tomorrow at 00:00 (an early hour on a later date is not in the past) (FR-08)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    await app.ctx.doLogin('sara@test.com', '123456', 'user');

    app.el('sessRequestId').value = '1';
    app.el('sessDate').value = localDate(1);
    app.el('sessTime').value = '00:00';
    await app.ctx.submitSession();

    assertNotContains(app.el('msgBox').innerHTML, 'مينفعش تختار تاريخ قديم', 'message box (no past-date error)');
    assertEqual(countCalls(backend, 'POST /sessions'), 1, 'number of session API calls');
});
