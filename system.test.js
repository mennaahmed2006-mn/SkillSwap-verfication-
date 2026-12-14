
var h = require('./test-helpers.js');
var test = h.test;
var assertEqual = h.assertEqual;
var assertContains = h.assertContains;
var assertNotContains = h.assertNotContains;
var createApp = h.createApp;
var createBackend = h.createBackend;

// ST-01
test('ST-01', 'Full skill-exchange workflow: register, request, accept, schedule, complete, review, rating (FR-01, FR-07, FR-08, FR-09)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    var a = app.ctx;

    // 1) Ahmed بيسجّل حساب جديد
    app.el('regName').value = 'Ahmed Mem';
    app.el('regEmail').value = 'ahmed@test.com';
    app.el('regPassword').value = 'secret1';
    await a.register();
    assertContains(app.el('msgBox').innerHTML, 'تم إنشاء الحساب', 'step 1: register message');
    assertEqual(app.el('page-dashboard').classList.contains('d-none'), false, 'step 1: dashboard hidden?');

    // 2) Ahmed بيضيف مهارة بيعلّمها
    app.el('skillName').value = 'JavaScript';
    app.el('skillType').value = 'teach';
    app.el('skillCategory').value = 'برمجة';
    app.el('skillLevel').value = 'intermediate';
    await a.addSkill();
    assertEqual(a.currentUser().teach.length, 1, 'step 2: Ahmed teach skills');

    // 3) Ahmed بيبعت طلب تبادل لـ Sara
    app.el('reqTargetId').value = '2';
    app.el('reqOffered').value = 'JavaScript';
    app.el('reqRequested').value = 'English';
    await a.submitRequest();
    assertEqual(backend.db.requests.length, 1, 'step 3: requests in backend');
    assertEqual(backend.db.requests[0].status, 'pending', 'step 3: request status');

    // 4) Ahmed بيخرج و Sara بتدخل وبتقبل الطلب
    await a.logout();
    assertEqual(a.currentUser(), null, 'step 4: user after logout');
    await a.doLogin('sara@test.com', '123456', 'user');
    var requestId = backend.db.requests[0].id;
    await a.respondRequest(requestId, 'accepted');
    assertEqual(backend.db.requests[0].status, 'accepted', 'step 4: request status after accept');

    // 5) Sara بتحدد موعد الجلسة
    a.openSessionModal(requestId);
    app.el('sessDate').value = '2099-12-31';
    app.el('sessTime').value = '18:00';
    await a.submitSession();
    assertEqual(backend.db.sessions.length, 1, 'step 5: sessions in backend');
    assertEqual(backend.db.sessions[0].status, 'scheduled', 'step 5: session status');
    a.showPage('sessions');
    assertContains(app.el('sessionsList').innerHTML, 'مجدولة', 'step 5: sessions page badge');

    // 6) الجلسة بتتم
    var sessionId = backend.db.sessions[0].id;
    await a.setSessionStatus(sessionId, 'completed');
    assertEqual(backend.db.sessions[0].status, 'completed', 'step 6: session status');
    assertContains(app.el('sessionsList').innerHTML, 'مكتملة', 'step 6: sessions page badge');

    // 7) Sara بتقيّم Ahmed بـ 5 نجوم
    a.openReviewModal(sessionId);
    app.el('revRating').value = '5';
    app.el('revComment').value = 'Great teacher';
    await a.submitReview();
    assertEqual(backend.db.reviews.length, 1, 'step 7: reviews in backend');
    assertContains(app.el('sessionsList').innerHTML, 'تم التقييم', 'step 7: reviewed label');
    assertNotContains(app.el('sessionsList').innerHTML, 'openReviewModal', 'step 7: review button gone (one review per reviewer)');

    // 8) Ahmed بيدخل ويلاقي تقييمه 5.0
    await a.logout();
    await a.doLogin('ahmed@test.com', 'secret1', 'user');
    assertEqual(a.getRating(a.currentUser().id), '5.0', 'step 8: Ahmed rating');
    assertEqual(app.el('dashRating').textContent, '5.0', 'step 8: dashboard rating box');
});

// ST-02
test('ST-02', 'Admin journey: wrong account type refused, admin logs in, deletes a user, the user can no longer log in (FR-02, FR-03, FR-05)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    var a = app.ctx;

    // 1) Omar بيحاول يدخل كأدمن وهو يوزر عادي
    await a.doLogin('omar@test.com', '123456', 'admin');
    assertContains(app.el('msgBox').innerHTML, 'نوع الحساب المختار لا يطابق', 'step 1: role mismatch message');
    assertEqual(a.currentUser(), null, 'step 1: user after refused login');

    // 2) الأدمن بيدخل بنوع الحساب الصح
    await a.doLogin('admin@skillswap.test', 'admin123', 'admin');
    assertEqual(a.activePage, 'admin', 'step 2: active page');
    assertEqual(app.el('adminLink').classList.contains('d-none'), false, 'step 2: admin link hidden?');
    assertContains(app.el('admUsersTable').innerHTML, 'Omar Hassan', 'step 2: Omar listed');

    // 3) الأدمن بيمسح Omar
    a.deleteUser(3);
    a.runConfirm();
    await app.settle();
    assertEqual(backend.db.users.length, 2, 'step 3: users in backend');
    assertNotContains(app.el('admUsersTable').innerHTML, 'Omar Hassan', 'step 3: Omar removed from the table');

    // 4) Omar مش قادر يدخل تاني
    await a.logout();
    await a.doLogin('omar@test.com', '123456', 'user');
    assertContains(app.el('msgBox').innerHTML, 'البريد أو كلمة المرور غلط', 'step 4: login of the deleted user');
    assertEqual(a.currentUser(), null, 'step 4: current user');

    // 5) Sara (يوزر عادي) مش مسموح لها بصفحة الأدمن
    await a.doLogin('sara@test.com', '123456', 'user');
    a.showPage('admin');
    assertEqual(a.activePage, 'home', 'step 5: active page for a normal user');
});

// ST-03
test('ST-03', 'Guest and member journey: protected pages, login, publish an unsafe post, like it twice, logout (FR-02, FR-04, FR-06, FR-10)', async function () {
    var backend = createBackend();
    var app = await createApp(backend);
    var a = app.ctx;

    // 1) الضيف بيشوف الصفحة الرئيسية
    assertContains(app.el('homePosts3').innerHTML, 'English', 'step 1: home shows a post to guests');

    // 2) الضيف مش بيدخل الصفحات المحمية
    a.showPage('requests');
    assertEqual(a.activePage, 'auth', 'step 2: requests page as guest');
    a.showPage('dashboard');
    assertEqual(a.activePage, 'auth', 'step 2: dashboard as guest');

    // 3) Sara بتدخل
    await a.doLogin('sara@test.com', '123456', 'user');
    assertEqual(a.activePage, 'dashboard', 'step 3: active page after login');

    // 4) بتنشر بوست فيه كود
    app.el('postType').value = 'teach';
    app.el('postSkill').value = 'Hack';
    app.el('postCategory').value = 'برمجة';
    app.el('postLevel').value = 'beginner';
    app.el('postText').value = '<script>alert(1)</script>';
    await a.publishPost();
    assertContains(app.el('feedList').innerHTML, '&lt;script&gt;', 'step 4: post text escaped in the feed');
    assertNotContains(app.el('feedList').innerHTML, '<script>', 'step 4: raw script tag');

    // 5) بتعمل لايك مرتين (لايك ثم إلغاء)
    var postId = backend.db.posts[backend.db.posts.length - 1].id;
    await a.toggleLike(postId);
    assertEqual(backend.db.posts[backend.db.posts.length - 1].likes.length, 1, 'step 5: likes after the first click');
    assertContains(app.el('feedList').innerHTML, 'like-btn liked', 'step 5: liked button style');
    await a.toggleLike(postId);
    assertEqual(backend.db.posts[backend.db.posts.length - 1].likes.length, 0, 'step 5: likes after the second click');

    // 6) بتخرج وتفضل الصفحات المحمية مقفولة
    await a.logout();
    a.showPage('dashboard');
    assertEqual(a.activePage, 'auth', 'step 6: dashboard after logout');
    assertEqual(a.storeGet('ss_token'), null, 'step 6: token after logout');
});
