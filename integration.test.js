
var h = require('./test-helpers.js');
var test = h.test;
var assertEqual = h.assertEqual;
var assertContains = h.assertContains;
var assertNotContains = h.assertNotContains;
var createApp = h.createApp;
var createBackend = h.createBackend;
var countCalls = h.countCalls;

// IT-01
test('IT-01', 'Login with valid data stores token and opens the dashboard (FR-02)', async function () {
    var app = await createApp(createBackend());

    app.el('loginEmail').value = 'sara@test.com';
    app.el('loginPassword').value = '123456';
    app.el('loginRole').value = 'user';
    await app.ctx.login();

    assertEqual(app.storage.ss_token, 'tok-2', 'token saved in localStorage');
    assertEqual(app.ctx.currentUser().name, 'Sara Ali', 'current user');
    assertEqual(app.el('navUserName').textContent, 'Sara Ali', 'navbar user name');
    assertEqual(app.el('page-dashboard').classList.contains('d-none'), false, 'dashboard hidden?');
    assertEqual(app.el('page-home').classList.contains('d-none'), true, 'home hidden?');
    assertContains(app.el('msgBox').innerHTML, 'أهلاً Sara Ali', 'welcome message');
});

// IT-02
test('IT-02', 'Login with a wrong password shows an error and stores no token (FR-02)', async function () {
    var app = await createApp(createBackend());

    app.el('loginEmail').value = 'sara@test.com';
    app.el('loginPassword').value = 'wrong-password';
    app.el('loginRole').value = 'user';
    await app.ctx.login();

    assertContains(app.el('msgBox').innerHTML, 'البريد أو كلمة المرور غلط', 'message box');
    assertEqual(app.ctx.storeGet('ss_token'), null, 'token in localStorage');
    assertEqual(app.ctx.currentUser(), null, 'current user');
});

// IT-03
test('IT-03', 'Login is refused when the selected account type does not match the role (FR-03)', async function () {
    var app = await createApp(createBackend());

    app.el('loginEmail').value = 'sara@test.com';
    app.el('loginPassword').value = '123456';
    app.el('loginRole').value = 'admin';
    await app.ctx.login();

    assertContains(app.el('msgBox').innerHTML, 'نوع الحساب المختار لا يطابق', 'message box');
    assertEqual(app.ctx.storeGet('ss_token'), null, 'token in localStorage');
    assertEqual(app.ctx.currentUser(), null, 'current user');
});

// IT-04
test('IT-04', 'A guest opening a protected page is redirected to the login form (FR-04)', async function () {
    var app = await createApp(createBackend());

    app.ctx.showPage('requests');

    assertEqual(app.ctx.activePage, 'auth', 'active page');
    assertEqual(app.el('page-auth').classList.contains('d-none'), false, 'auth page hidden?');
    assertEqual(app.el('page-requests').classList.contains('d-none'), true, 'requests page hidden?');
    assertEqual(app.el('loginForm').classList.contains('d-none'), false, 'login form hidden?');
    assertContains(app.el('msgBox').innerHTML, 'سجّل دخولك الأول', 'warning message');
});

// IT-05
test('IT-05', 'Publishing a post saves it through the API and shows it in the feed (FR-06)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    await app.ctx.doLogin('sara@test.com', '123456', 'user');

    app.el('postType').value = 'teach';
    app.el('postSkill').value = 'Python';
    app.el('postCategory').value = 'برمجة';
    app.el('postLevel').value = 'beginner';
    app.el('postText').value = 'Python basics for beginners';
    app.el('postAddSkill').checked = true;
    await app.ctx.publishPost();

    assertEqual(backend.db.posts.length, 2, 'posts stored in the backend');
    assertContains(app.el('feedList').innerHTML, 'Python basics for beginners', 'feed list');
    assertContains(app.el('mySkillsBox').innerHTML, 'Python', 'my skills box (addSkill checked)');
    assertContains(app.el('msgBox').innerHTML, 'تم نشر البوست', 'success message');
});

// IT-06
test('IT-06', 'HTML typed by a user is escaped when the post is rendered (FR-10)', async function () {
    var app = await createApp(createBackend());
    await app.ctx.doLogin('sara@test.com', '123456', 'user');

    app.el('postType').value = 'teach';
    app.el('postSkill').value = 'Hack';
    app.el('postCategory').value = 'برمجة';
    app.el('postLevel').value = 'beginner';
    app.el('postText').value = '<img src=x onerror=alert(1)>';
    await app.ctx.publishPost();

    assertContains(app.el('feedList').innerHTML, '&lt;img src=x', 'feed list (escaped text)');
    assertNotContains(app.el('feedList').innerHTML, '<img', 'feed list (raw tag)');
});

// IT-07
test('IT-07', 'Sending an exchange request creates a pending request, a notification and shows it in Sent (FR-07)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    await app.ctx.doLogin('sara@test.com', '123456', 'user');

    app.el('reqTargetId').value = '3';
    app.el('reqOffered').value = 'English';
    app.el('reqRequested').value = 'Photoshop';
    await app.ctx.submitRequest();
    app.ctx.showPage('requests');

    assertEqual(backend.db.requests.length, 1, 'requests stored in the backend');
    assertEqual(backend.db.requests[0].status, 'pending', 'request status');
    assertEqual(backend.db.notifications.length, 1, 'notifications created');
    assertEqual(backend.db.notifications[0].userId, 3, 'notification receiver');
    assertContains(app.el('sentList').innerHTML, 'Omar Hassan', 'sent list (receiver name)');
    assertContains(app.el('sentList').innerHTML, 'قيد الانتظار', 'sent list (status badge)');
});

// IT-08
test('IT-08', 'An expired token is removed and the site loads as a guest (FR-04)', async function () {
    var backend = createBackend();
    var app = await createApp(backend, { token: 'tok-999' });

    assertEqual(app.ctx.storeGet('ss_token'), null, 'stale token in localStorage');
    assertEqual(app.ctx.currentUser(), null, 'current user');
    assertEqual(app.el('navGuest').classList.contains('d-none'), false, 'guest navbar hidden?');
    assertEqual(countCalls(backend, 'GET /bootstrap'), 2, 'bootstrap calls (1st rejected, 2nd as guest)');
});

// IT-09
test('IT-09', 'A normal user opening the admin page is sent back to the home page (FR-05)', async function () {
    var app = await createApp(createBackend());
    await app.ctx.doLogin('sara@test.com', '123456', 'user');

    app.ctx.showPage('admin');

    assertEqual(app.ctx.activePage, 'home', 'active page');
    assertEqual(app.el('page-home').classList.contains('d-none'), false, 'home page hidden?');
    assertEqual(app.el('page-admin').classList.contains('d-none'), true, 'admin page hidden?');
    assertContains(app.el('msgBox').innerHTML, 'الصفحة دي للأدمن بس', 'message box');
});

// IT-10
test('IT-10', 'Admin login opens the admin page and shows the admin link (FR-02, FR-05)', async function () {
    var app = await createApp(createBackend());

    app.el('loginEmail').value = 'admin@skillswap.test';
    app.el('loginPassword').value = 'admin123';
    app.el('loginRole').value = 'admin';
    await app.ctx.login();

    assertEqual(app.ctx.activePage, 'admin', 'active page');
    assertEqual(app.el('page-admin').classList.contains('d-none'), false, 'admin page hidden?');
    assertEqual(app.el('adminLink').classList.contains('d-none'), false, 'admin link hidden?');
    assertContains(app.el('msgBox').innerHTML, 'تم تسجيل الدخول كمسؤول', 'welcome message');
});

// IT-11
test('IT-11', 'Admin deletes a user after confirmation and the user disappears (FR-05)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    await app.ctx.doLogin('admin@skillswap.test', 'admin123', 'admin');

    app.ctx.deleteUser(3);
    app.ctx.runConfirm();
    await app.settle();

    assertEqual(backend.db.users.length, 2, 'users left in the backend');
    assertEqual(app.ctx.findUser(3), null, 'findUser(3) after deletion');
    assertNotContains(app.el('admUsersTable').innerHTML, 'Omar Hassan', 'admin users table');
    assertContains(app.el('msgBox').innerHTML, 'تم حذف المستخدم', 'message box');
});

// IT-12
test('IT-12', 'A user with no reviews sees "-" instead of a rating on the dashboard (FR-09)', async function () {
    var app = await createApp(createBackend());
    await app.ctx.doLogin('sara@test.com', '123456', 'user');

    assertEqual(app.el('dashRating').textContent, '-', 'dashboard rating box');
});

// بيجهّز طلب مقبول وجلسة مكتملة بين Sara (2) و Omar (3) جوه الـ backend المزيّف
function addCompletedSession(backend) {
    backend.db.requests.push({ id: 1, senderId: 2, receiverId: 3, offeredSkill: 'English', requestedSkill: 'Photoshop', status: 'accepted', createdAt: '2026-12-08' });
    backend.db.sessions.push({ id: 1, requestId: 1, date: '2099-12-31', time: '18:00', status: 'completed' });
}

// IT-13
test('IT-13', 'HTML typed in a name, bio or skill is escaped on the explore, members and admin pages (FR-10)', async function () {
    var backend = createBackend();
    var bad = '<img src=x onerror=alert(1)>';
    backend.db.users[2].name = bad;
    backend.db.users[2].bio = bad;
    backend.db.users[2].teach = [{ name: bad, category: 'تصميم', level: 'beginner' }];

    var app = await createApp(backend);
    await app.ctx.doLogin('sara@test.com', '123456', 'user');
    app.ctx.showPage('explore');
    assertNotContains(app.el('exploreList').innerHTML, '<img', 'explore list (raw tag)');
    app.ctx.showPage('dashboard');
    assertNotContains(app.el('membersBox').innerHTML, '<img', 'members box (raw tag)');

    var adminApp = await createApp(backend);
    await adminApp.ctx.doLogin('admin@skillswap.test', 'admin123', 'admin');
    assertNotContains(adminApp.el('admUsersTable').innerHTML, '<img', 'admin users table (raw tag)');
    assertContains(adminApp.el('admUsersTable').innerHTML, '&lt;img', 'admin users table (escaped text)');
});

// IT-14
test('IT-14', 'Each side of a completed session can review once: the other side still sees the review button (FR-09)', async function () {
    var backend = createBackend();
    addCompletedSession(backend);
    var app = await createApp(backend);

    await app.ctx.doLogin('sara@test.com', '123456', 'user');
    app.ctx.showPage('sessions');
    assertContains(app.el('sessionsList').innerHTML, 'openReviewModal(1)', 'Sara before reviewing');
    app.ctx.openReviewModal(1);
    app.el('revRating').value = '4';
    app.el('revComment').value = 'Nice';
    await app.ctx.submitReview();
    assertContains(app.el('sessionsList').innerHTML, 'تم التقييم', 'Sara after reviewing');
    assertNotContains(app.el('sessionsList').innerHTML, 'openReviewModal', 'Sara after reviewing (button gone)');

    await app.ctx.logout();
    await app.ctx.doLogin('omar@test.com', '123456', 'user');
    app.ctx.showPage('sessions');
    assertContains(app.el('sessionsList').innerHTML, 'openReviewModal(1)', 'Omar has not reviewed yet');
});

// IT-15
test('IT-15', 'The admin page lists the requests and sessions of all users (FR-05)', async function () {
    var backend = createBackend();
    addCompletedSession(backend);
    var app = await createApp(backend);
    await app.ctx.doLogin('admin@skillswap.test', 'admin123', 'admin');

    assertContains(app.el('admRequestsList').innerHTML, 'Sara Ali', 'requests list (sender)');
    assertContains(app.el('admRequestsList').innerHTML, 'Omar Hassan', 'requests list (receiver)');
    assertContains(app.el('admSessionsList').innerHTML, '2099-12-31', 'sessions list (date)');
    assertContains(app.el('admSessionsList').innerHTML, 'مكتملة', 'sessions list (status badge)');
    assertEqual(app.el('admRequests').textContent, '1', 'admin requests counter');
    assertEqual(app.el('admSessions').textContent, '1', 'admin sessions counter');
});
