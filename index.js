
var KEY_USERS = 'ss_users';
var KEY_POSTS = 'ss_posts';
var KEY_REQUESTS = 'ss_requests';
var KEY_SESSIONS = 'ss_sessions';
var KEY_REVIEWS = 'ss_reviews';
var KEY_NOTIFS = 'ss_notifs';
var KEY_CATEGORIES = 'ss_categories';
var KEY_CURRENT = 'ss_current';
var KEY_TOKEN = 'ss_token';
var KEY_STATS = 'ss_stats';

var PAGES = ['home', 'auth', 'dashboard', 'explore', 'profile', 'requests', 'sessions', 'notifications', 'admin'];
var PROTECTED = ['dashboard', 'profile', 'requests', 'sessions', 'notifications', 'admin'];
var COLORS = ['#5b3df5', '#e5489a', '#16a085', '#e67e22', '#2c7be5', '#8e44ad', '#c0392b', '#0e9aa7'];

var memoryStore = {};
var feedFilter = 'all';
var pendingAction = null;
var activePage = 'home';

function storeGet(key) {
    try {
        var v = localStorage.getItem(key);
        return v;
    } catch (e) {
        if (memoryStore.hasOwnProperty(key)) {
            return memoryStore[key];
        }
        return null;
    }
}

function storeSet(key, value) {
    memoryStore[key] = value;
    try {
        localStorage.setItem(key, value);
    } catch (e) {

    }
}

function storeRemove(key) {
    delete memoryStore[key];
    try {
        localStorage.removeItem(key);
    } catch (e) {
    }
}

function getData(key) {
    var raw = memoryStore[key];
    if (raw) {
        return JSON.parse(raw);
    }
    return [];
}

function saveData(key, arr) {
    memoryStore[key] = JSON.stringify(arr);
}

async function apiRequest(path, method, body) {
    var headers = { 'Content-Type': 'application/json' };
    var token = storeGet(KEY_TOKEN);
    if (token) {
        headers.Authorization = 'Bearer ' + token;
    }

    var response = await fetch('/api' + path, {
        method: method || 'GET',
        headers: headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (response.status === 204) {
        return null;
    }
    var payload = await response.json();
    if (!response.ok) {
        var error = new Error(payload && payload.error && payload.error.message
            ? payload.error.message
            : 'The request failed');
        error.status = response.status;
        throw error;
    }
    return payload;
}

async function refreshBootstrap() {
    var data;
    try {
        data = await apiRequest('/bootstrap');
    } catch (error) {
        if (error.status !== 401 || !storeGet(KEY_TOKEN)) {
            throw error;
        }
        storeRemove(KEY_TOKEN);
        storeRemove(KEY_CURRENT);
        data = await apiRequest('/bootstrap');
    }

    saveData(KEY_USERS, data.users || []);
    saveData(KEY_POSTS, data.posts || []);
    saveData(KEY_REQUESTS, data.requests || []);
    saveData(KEY_SESSIONS, data.sessions || []);
    saveData(KEY_REVIEWS, data.reviews || []);
    saveData(KEY_NOTIFS, data.notifications || []);
    saveData(KEY_CATEGORIES, data.categories || []);
    memoryStore[KEY_STATS] = JSON.stringify(data.stats || {});
    if (data.currentUser) {
        storeSet(KEY_CURRENT, String(data.currentUser.id));
    } else {
        storeRemove(KEY_CURRENT);
    }
    return data;
}

async function apiAction(path, method, body) {
    try {
        await apiRequest(path, method, body);
        await refreshBootstrap();
        updateNavbar();
        renderActivePage();
        return true;
    } catch (error) {
        if (error.status === 401) {
            storeRemove(KEY_TOKEN);
            storeRemove(KEY_CURRENT);
            try {
                await refreshBootstrap();
            } catch (refreshError) {
                showMsg(refreshError.message || 'تعذر تحميل بيانات المنصة', 'danger');
                return false;
            }
            showPage('auth');
            showAuthTab('login');
        }
        showMsg(error.message || 'تعذر الاتصال بالخادم', 'danger');
        return false;
    }
}

//  دوال مساعدة 
function esc(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function todayDate() {
    return new Date().toISOString().slice(0, 10);
}

//solve defect
// بيقارن التاريخ والوقت المختارين مع الوقت الحالي بتوقيت الجهاز
function isPastSession(date, time) {
    var chosen = new Date(date + 'T' + time);
    return chosen < new Date();
}

function findUser(id) {
    var users = getData(KEY_USERS);
    for (var i = 0; i < users.length; i++) {
        if (users[i].id === id) {
            return users[i];
        }
    }
    return null;
}

function userName(id) {
    var u = findUser(id);
    if (u) {
        return u.name;
    }
    return 'مستخدم محذوف';
}

function currentUser() {
    var id = storeGet(KEY_CURRENT);
    if (id) {
        return findUser(Number(id));
    }
    return null;
}

function avatarHtml(user, extraClass) {
    var color = COLORS[0];
    var letter = '?';
    if (user) {
        color = COLORS[user.id % COLORS.length];
        letter = user.name.charAt(0);
    }
    return `<div class="avatar ${extraClass}" style="background:${color};">${esc(letter)}</div>`;
}

function levelText(level) {
    if (level === 'beginner') {
        return 'مبتدئ';
    } else if (level === 'intermediate') {
        return 'متوسط';
    } else {
        return 'متقدم';
    }
}

function statusBadge(status) {
    if (status === 'pending') {
        return '<span class="badge bg-warning text-dark">قيد الانتظار</span>';
    } else if (status === 'accepted') {
        return '<span class="badge bg-success">مقبول</span>';
    } else if (status === 'rejected') {
        return '<span class="badge bg-danger">مرفوض</span>';
    } else if (status === 'cancelled') {
        return '<span class="badge bg-secondary">ملغي</span>';
    } else if (status === 'scheduled') {
        return '<span class="badge bg-primary">مجدولة</span>';
    } else if (status === 'completed') {
        return '<span class="badge bg-success">مكتملة</span>';
    } else {
        return '<span class="badge bg-secondary">' + esc(status) + '</span>';
    }
}

function showMsg(text, type) {
    var box = document.getElementById('msgBox');
    box.innerHTML = `<div class="alert alert-${type} shadow">${esc(text)}</div>`;
    setTimeout(function () {
        box.innerHTML = '';
    }, 3000);
}

function openModal(id) {
    var modal = bootstrap.Modal.getOrCreateInstance(document.getElementById(id));
    modal.show();
}

function closeModal(id) {
    var modal = bootstrap.Modal.getInstance(document.getElementById(id));
    if (modal) {
        modal.hide();
    }
}

function askConfirm(message, action) {
    document.getElementById('confirmText').textContent = message;
    pendingAction = action;
    openModal('confirmModal');
}

function runConfirm() {
    closeModal('confirmModal');
    if (pendingAction) {
        pendingAction();
    }
    pendingAction = null;
}

function getRating(userId) {
    var reviews = getData(KEY_REVIEWS);
    var sum = 0;
    var count = 0;
    for (var i = 0; i < reviews.length; i++) {
        if (reviews[i].revieweeId === userId) {
            sum = sum + Number(reviews[i].rating);
            count++;
        }
    }
    if (count === 0) {
        return 0;
    }
    return (sum / count).toFixed(1);
}

function stars(n) {
    var s = '';
    for (var i = 1; i <= 5; i++) {
        if (i <= n) {
            s += '<span class="star">★</span>';
        } else {
            s += '<span class="star" style="opacity:.3">★</span>';
        }
    }
    return s;
}

function skillPills(list, cssClass, max) {
    var html = '';
    var count = list.length;
    if (max && count > max) {
        count = max;
    }
    for (var i = 0; i < count; i++) {
        html += `<span class="pill ${cssClass}">${esc(list[i].name)}</span>`;
    }
    if (max && list.length > max) {
        html += `<span class="pill gray">+${list.length - max}</span>`;
    }
    if (html === '') {
        html = '<span class="text-secondary small">—</span>';
    }
    return html;
}

// ===================== التنقل بين الصفحات =====================
function goAuth(tab) {
    showPage('auth');
    showAuthTab(tab);
}

function showPage(name) {
    var me = currentUser();

    var needLogin = false;
    for (var i = 0; i < PROTECTED.length; i++) {
        if (PROTECTED[i] === name) {
            needLogin = true;
        }
    }

    if (needLogin && !me) {
        showMsg('سجّل دخولك الأول علشان تستخدم الصفحة دي', 'warning');
        name = 'auth';
        showAuthTab('login');
    }

    if (name === 'admin' && me && me.role !== 'admin') {
        showMsg('الصفحة دي للأدمن بس', 'danger');
        name = 'home';
    }

    activePage = name;
    for (var j = 0; j < PAGES.length; j++) {
        document.getElementById('page-' + PAGES[j]).classList.add('d-none');
    }
    document.getElementById('page-' + name).classList.remove('d-none');

    if (name === 'home') { renderHome(); }
    if (name === 'dashboard') { renderDashboard(); }
    if (name === 'explore') { renderExplore(); }
    if (name === 'profile') { renderProfile(); }
    if (name === 'requests') { renderRequests(); }
    if (name === 'sessions') { renderSessions(); }
    if (name === 'notifications') { renderNotifications(); }
    if (name === 'admin') { renderAdmin(); }

    updateNavbar();
    window.scrollTo(0, 0);
}

function renderActivePage() {
    if (activePage === 'home') { renderHome(); }
    if (activePage === 'dashboard') { renderDashboard(); }
    if (activePage === 'explore') { renderExplore(); }
    if (activePage === 'profile') { renderProfile(); }
    if (activePage === 'requests') { renderRequests(); }
    if (activePage === 'sessions') { renderSessions(); }
    if (activePage === 'notifications') { renderNotifications(); }
    if (activePage === 'admin') { renderAdmin(); }
}

function updateNavbar() {
    var me = currentUser();
    var navUsers = document.getElementsByClassName('nav-user');

    if (me) {
        document.getElementById('navGuest').classList.add('d-none');
        document.getElementById('navUser').classList.remove('d-none');
        document.getElementById('navUser').classList.add('d-flex');
        document.getElementById('navUserName').textContent = me.name;
        document.getElementById('navAvatar').textContent = me.name.charAt(0);
        document.getElementById('navAvatar').style.background = COLORS[me.id % COLORS.length];
        for (var i = 0; i < navUsers.length; i++) {
            navUsers[i].classList.remove('d-none');
        }
        if (me.role === 'admin') {
            document.getElementById('adminLink').classList.remove('d-none');
        } else {
            document.getElementById('adminLink').classList.add('d-none');
        }

        var notifs = getData(KEY_NOTIFS);
        var unread = 0;
        for (var j = 0; j < notifs.length; j++) {
            if (notifs[j].userId === me.id && notifs[j].isRead === false) {
                unread++;
            }
        }
        var badge = document.getElementById('notifBadge');
        badge.textContent = unread;
        if (unread > 0) {
            badge.classList.remove('d-none');
        } else {
            badge.classList.add('d-none');
        }
    } else {
        document.getElementById('navGuest').classList.remove('d-none');
        document.getElementById('navUser').classList.add('d-none');
        document.getElementById('navUser').classList.remove('d-flex');
        for (var k = 0; k < navUsers.length; k++) {
            navUsers[k].classList.add('d-none');
        }
        document.getElementById('adminLink').classList.add('d-none');
    }
}

// ===================== تسجيل الدخول والخروج =====================
function showAuthTab(tab) {
    if (tab === 'login') {
        document.getElementById('loginForm').classList.remove('d-none');
        document.getElementById('registerForm').classList.add('d-none');
        document.getElementById('authSideTitle').textContent = 'مستخدم جديد؟';
        document.getElementById('authSideText').textContent = 'أنشئ حساب وابدأ تبادل المهارات مع الناس';
        document.getElementById('authSideBtn').textContent = 'إنشاء حساب';
        document.getElementById('authSideBtn').setAttribute('onclick', "showAuthTab('register');");
    } else {
        document.getElementById('registerForm').classList.remove('d-none');
        document.getElementById('loginForm').classList.add('d-none');
        document.getElementById('authSideTitle').textContent = 'عندك حساب؟';
        document.getElementById('authSideText').textContent = 'سجّل دخولك وكمّل تبادل المهارات مع مجتمعك';
        document.getElementById('authSideBtn').textContent = 'تسجيل الدخول';
        document.getElementById('authSideBtn').setAttribute('onclick', "showAuthTab('login');");
    }
}

async function register() {
    var name = document.getElementById('regName').value.trim();
    var email = document.getElementById('regEmail').value.trim().toLowerCase();
    var password = document.getElementById('regPassword').value;

    if (name === '' || email === '' || password === '') {
        showMsg('من فضلك املأ كل الحقول', 'danger');
        return;
    }
    if (password.length < 6) {
        showMsg('كلمة المرور لازم تكون 6 أحرف على الأقل', 'danger');
        return;
    }

    try {
        var result = await apiRequest('/auth/register', 'POST', { name: name, email: email, password: password });
        storeSet(KEY_TOKEN, result.token);
        await refreshBootstrap();
        document.getElementById('registerForm').reset();
        showMsg('تم إنشاء الحساب 🎉 انشر أول مهارة ليك!', 'success');
        showPage('dashboard');
    } catch (error) {
        showMsg(error.message || 'تعذر إنشاء الحساب', 'danger');
    }
}

async function login() {
    var email = document.getElementById('loginEmail').value.trim().toLowerCase();
    var password = document.getElementById('loginPassword').value;
    var selectedRole = document.getElementById('loginRole').value;
    await doLogin(email, password, selectedRole);
}

async function doLogin(email, password, selectedRole) {
    try {
        var result = await apiRequest('/auth/login', 'POST', { email: email, password: password });
        if (result.user.role !== selectedRole) {
            showMsg('نوع الحساب المختار لا يطابق صلاحيات هذا الحساب', 'danger');
            return;
        }
        storeSet(KEY_TOKEN, result.token);
        await refreshBootstrap();
        var me = currentUser();
        if (!me) {
            throw new Error('تعذر التحقق من الحساب بعد تسجيل الدخول');
        }
        document.getElementById('loginForm').reset();
        if (me.role === 'admin') {
            showMsg('أهلاً ' + me.name + ' 👋 تم تسجيل الدخول كمسؤول للمنصة', 'success');
            showPage('admin');
        } else {
            showMsg('أهلاً ' + result.user.name + ' 👋', 'success');
            showPage('dashboard');
        }
    } catch (error) {
        showMsg(error.message || 'البريد أو كلمة المرور غلط', 'danger');
    }
}

async function logout() {
    storeRemove(KEY_TOKEN);
    storeRemove(KEY_CURRENT);
    try {
        await refreshBootstrap();
    } catch (error) {
        showMsg(error.message || 'تعذر تحديث البيانات', 'danger');
    }
    showMsg('تم تسجيل الخروج', 'info');
    showPage('home');
}

// ===================== الصفحة الرئيسية =====================
function showAllPosts() {
    if (!currentUser()) {
        goAuth('login');
        return;
    }
    showPage('dashboard');
}

function renderHome() {
    var me = currentUser();
    var stats = JSON.parse(memoryStore[KEY_STATS] || '{}');
    var posts = getData(KEY_POSTS);
    document.getElementById('homeUsers').textContent = stats.users || 0;
    document.getElementById('homeSkills').textContent = stats.skills || 0;
    document.getElementById('homePosts').textContent = stats.posts || posts.length;
    document.getElementById('homeRequests').textContent = stats.requests || 0;
    document.getElementById('homeSessions').textContent = stats.sessions || 0;

    var html = '';
    var shown = 0;
    for (var j = 0; j < posts.length && shown < 3; j++) {
        var p = posts[j];
        var author = findUser(p.userId);
        var badge = '<span class="badge-teach">🎓 بيعلّم</span>';
        if (p.type === 'learn') {
            badge = '<span class="badge-learn">📚 عايز يتعلم</span>';
        }
        var authorName = 'مستخدم محذوف';
        if (author) {
            authorName = author.name;
        }
        html += `<div class="col-md-4"><div class="card-soft p-3 h-100 hover-lift">
            <div class="d-flex align-items-center gap-2 mb-2">${avatarHtml(author, '')}<div><b>${esc(authorName)}</b><br>${badge}</div></div>
            <h5 class="fw-bold">${esc(p.skill)}</h5>
            <p class="text-secondary small">${esc(p.text)}</p>
            <button class="btn btn-soft btn-sm" onclick="showAllPosts();">${me ? 'شوف كل المنشورات ←' : 'سجّل الدخول لمشاهدة الكل ←'}</button></div></div>`;
        shown++;
    }
    if (!shown) {
        html = '<div class="col-12"><div class="card-soft p-4 text-center text-secondary">لسه مفيش منشورات متاحة.</div></div>';
    }
    document.getElementById('homePosts3').innerHTML = html;
}

// ===================== التصنيفات =====================
function fillCategorySelect(selectId, withAll) {
    var cats = getData(KEY_CATEGORIES);
    var select = document.getElementById(selectId);
    var old = select.value;
    var html = '';
    if (withAll) {
        html += '<option value="">كل التصنيفات</option>';
    }
    for (var i = 0; i < cats.length; i++) {
        html += `<option value="${esc(cats[i].name)}">${esc(cats[i].name)}</option>`;
    }
    select.innerHTML = html;
    if (cats.some(function (category) { return category.name === old; })) {
        select.value = old;
    } else {
        select.selectedIndex = withAll ? 0 : cats.length ? 0 : -1;
    }
}

// ===================== لوحة التحكم =====================
function findRequest(id) {
    var requests = getData(KEY_REQUESTS);
    for (var i = 0; i < requests.length; i++) {
        if (requests[i].id === id) {
            return requests[i];
        }
    }
    return null;
}

function sessionForRequest(requestId) {
    var sessions = getData(KEY_SESSIONS);
    for (var i = 0; i < sessions.length; i++) {
        if (sessions[i].requestId === requestId) {
            return sessions[i];
        }
    }
    return null;
}

function renderDashboard() {
    var me = currentUser();
    document.getElementById('dashName').textContent = me.name;
    fillCategorySelect('postCategory', false);

    var requests = getData(KEY_REQUESTS);
    var incoming = 0;
    var sent = 0;
    for (var i = 0; i < requests.length; i++) {
        if (requests[i].receiverId === me.id && requests[i].status === 'pending') {
            incoming++;
        }
        if (requests[i].senderId === me.id) {
            sent++;
        }
    }
    document.getElementById('dashIncoming').textContent = incoming;
    document.getElementById('dashSent').textContent = sent;

    var rating = getRating(me.id);
    if (rating === 0) {
        document.getElementById('dashRating').textContent = '-';
    } else {
        document.getElementById('dashRating').textContent = rating;
    }

    // الجلسات القادمة
    var sessions = getData(KEY_SESSIONS);
    var sessHtml = '';
    var sessCount = 0;
    for (var j = 0; j < sessions.length; j++) {
        var s = sessions[j];
        var req = findRequest(s.requestId);
        if (req && s.status === 'scheduled' && (req.senderId === me.id || req.receiverId === me.id)) {
            sessCount++;
            var otherId = req.senderId;
            if (req.senderId === me.id) {
                otherId = req.receiverId;
            }
            sessHtml += `<div class="item-row"><b>${esc(userName(otherId))}</b><br><small>📅 ${esc(s.date)} — 🕒 ${esc(s.time)}</small><br><small class="text-secondary">${esc(req.offeredSkill)} ⇄ ${esc(req.requestedSkill)}</small></div>`;
        }
    }
    if (sessHtml === '') {
        sessHtml = '<p class="text-secondary small mb-0">مفيش جلسات قادمة. ابعت طلب تبادل وحدد موعد!</p>';
    }
    document.getElementById('dashSessions').textContent = sessCount;
    document.getElementById('dashSessionsList').innerHTML = sessHtml;

    renderMySkills();
    renderMembers();
    renderFeed();
}

function renderMySkills() {
    var me = currentUser();
    var html = '<small class="text-secondary d-block">بعلّم:</small>' + skillPills(me.teach, '', 0);
    html += '<small class="text-secondary d-block mt-2">عايز أتعلم:</small>' + skillPills(me.learn, 'learn', 0);
    document.getElementById('mySkillsBox').innerHTML = html;
}

function renderMembers() {
    var me = currentUser();
    var users = getData(KEY_USERS);
    var html = '';
    var shown = 0;
    for (var i = 0; i < users.length; i++) {
        var u = users[i];
        if (u.role === 'admin' || u.id === me.id) {
            continue;
        }
        if (shown >= 6) {
            break;
        }
        shown++;
        html += `<div class="member-row">
            ${avatarHtml(u, '')}
            <div class="flex-grow-1">
                <b>${esc(u.name)}</b>
                <div>${skillPills(u.teach, '', 3)}</div>
            </div>
            <button class="btn btn-soft btn-sm" onclick="openRequestModal(${u.id}, '', '');">تبادل</button>
        </div>`;
    }
    if (html === '') {
        html = '<p class="text-secondary small mb-0">مفيش أعضاء تانيين لسه.</p>';
    }
    document.getElementById('membersBox').innerHTML = html;
}

// ===================== البوستات (الفيد) =====================
function setFeedFilter(name) {
    feedFilter = name;
    var names = ['all', 'teach', 'learn', 'mine'];
    for (var i = 0; i < names.length; i++) {
        var btn = document.getElementById('feedTab-' + names[i]);
        if (names[i] === name) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    }
    renderFeed();
}

async function publishPost() {
    var type = document.getElementById('postType').value;
    var skill = document.getElementById('postSkill').value.trim();
    var category = document.getElementById('postCategory').value;
    var level = document.getElementById('postLevel').value;
    var text = document.getElementById('postText').value.trim();
    var addSkillToo = document.getElementById('postAddSkill').checked;

    if (skill === '') {
        showMsg('اكتب اسم المهارة الأول', 'danger');
        return;
    }
    if (text === '') {
        showMsg('اكتب تفاصيل البوست', 'danger');
        return;
    }

    if (!(await apiAction('/posts', 'POST', {
        type: type,
        skill: skill,
        category: category,
        level: level,
        text: text,
        addSkill: addSkillToo
    }))) {
        return;
    }

    document.getElementById('postSkill').value = '';
    document.getElementById('postText').value = '';
    showMsg('تم نشر البوست 🎉', 'success');
    setFeedFilter('all');
    renderMySkills();
}

async function toggleLike(postId) {
    if (await apiAction('/posts/' + postId + '/like', 'POST', {})) {
        renderFeed();
    }
}

function deletePost(postId) {
    askConfirm('هتمسح البوست ده؟', async function () {
        if (await apiAction('/posts/' + postId, 'DELETE')) {
            showMsg('تم حذف البوست', 'info');
        }
    });
}

function postAction(postId) {
    var posts = getData(KEY_POSTS);
    for (var i = 0; i < posts.length; i++) {
        if (posts[i].id === postId) {
            openRequestModal(posts[i].userId, posts[i].type, posts[i].skill);
        }
    }
}

function renderFeed() {
    var me = currentUser();
    var q = document.getElementById('feedSearch').value.trim().toLowerCase();
    var posts = getData(KEY_POSTS);
    var html = '';
    var count = 0;

    for (var i = posts.length - 1; i >= 0; i--) {
        var p = posts[i];

        if (feedFilter === 'teach' && p.type !== 'teach') { continue; }
        if (feedFilter === 'learn' && p.type !== 'learn') { continue; }
        if (feedFilter === 'mine' && (!me || p.userId !== me.id)) { continue; }

        var author = findUser(p.userId);
        var authorName = 'مستخدم محذوف';
        if (author) {
            authorName = author.name;
        }

        if (q !== '') {
            var hay = (p.skill + ' ' + p.text + ' ' + authorName).toLowerCase();
            if (hay.indexOf(q) === -1) {
                continue;
            }
        }

        count++;
        var badge = '<span class="badge-teach">🎓 بيعلّم</span>';
        var actionText = 'اطلب تبادل ⇄';
        if (p.type === 'learn') {
            badge = '<span class="badge-learn">📚 عايز يتعلم</span>';
            actionText = 'أقدر أعلّمك ⇄';
        }

        var rating = '';
        if (author && getRating(author.id) !== 0) {
            rating = ` · <span class="star">★</span> ${getRating(author.id)}`;
        }

        var liked = false;
        if (me) {
            for (var k = 0; k < p.likes.length; k++) {
                if (p.likes[k] === me.id) {
                    liked = true;
                }
            }
        }
        var likeClass = 'like-btn';
        var heart = '🤍';
        if (liked) {
            likeClass = 'like-btn liked';
            heart = '❤️';
        }

        var actions = '';
        if (!me) {
            actions += `<button class="btn btn-soft btn-sm" onclick="goAuth('login');">سجّل الدخول للتفاعل</button>`;
        } else if (p.userId !== me.id) {
            actions += `<button class="btn btn-brand btn-sm" onclick="postAction(${p.id});">${actionText}</button>`;
        }
        if (me && (p.userId === me.id || me.role === 'admin')) {
            actions += ` <button class="btn btn-outline-danger btn-sm rounded-3" onclick="deletePost(${p.id});">🗑 حذف</button>`;
        }
        var likeButton = me
            ? `<button class="${likeClass}" onclick="toggleLike(${p.id});">${heart} ${p.likes.length}</button>`
            : `<span class="like-btn">${heart} ${p.likes.length}</span>`;

        var otherSkills = '';
        if (author) {
            otherSkills = `<div class="mt-2"><small class="text-secondary">بيعلّم:</small> ${skillPills(author.teach, '', 4)} <small class="text-secondary">عايز يتعلم:</small> ${skillPills(author.learn, 'learn', 3)}</div>`;
        }

        html += `<div class="post-card">
            <div class="d-flex align-items-center gap-3 mb-2">
                ${avatarHtml(author, '')}
                <div class="flex-grow-1"><b>${esc(authorName)}</b>${rating}<br><small class="text-secondary">${esc(p.createdAt)}</small></div>
                ${badge}
            </div>
            <h5 class="fw-bold mb-1">${esc(p.skill)} <span class="pill">${esc(p.category)}</span> <span class="pill gray">${levelText(p.level)}</span></h5>
            <p class="mb-1">${esc(p.text)}</p>
            ${otherSkills}
            <div class="d-flex justify-content-between align-items-center mt-3">
                ${likeButton}
                <div>${actions}</div>
            </div>
        </div>`;
    }

    if (html === '') {
        html = '<div class="card-soft p-4 text-center text-secondary">مفيش منشورات مطابقة. كن أول واحد ينشر! ✨</div>';
    }
    document.getElementById('feedList').innerHTML = html;
}

// ===================== استكشاف =====================
function resetFilters() {
    document.getElementById('searchInput').value = '';
    document.getElementById('categoryFilter').value = '';
    document.getElementById('levelFilter').value = '';
    renderExplore();
}

function renderExplore() {
    fillCategorySelect('categoryFilter', true);

    var me = currentUser();
    var q = document.getElementById('searchInput').value.trim().toLowerCase();
    var cat = document.getElementById('categoryFilter').value;
    var lvl = document.getElementById('levelFilter').value;
    var filterActive = (q !== '' || cat !== '' || lvl !== '');

    var users = getData(KEY_USERS);
    var html = '';
    var count = 0;

    for (var i = 0; i < users.length; i++) {
        var u = users[i];
        if (u.role === 'admin') {
            continue;
        }
        if (me && u.id === me.id) {
            continue;
        }

        var match = true;
        if (filterActive) {
            match = false;
            for (var j = 0; j < u.teach.length; j++) {
                var sk = u.teach[j];
                var ok = true;
                if (q !== '' && sk.name.toLowerCase().indexOf(q) === -1 && u.name.toLowerCase().indexOf(q) === -1) {
                    ok = false;
                }
                if (cat !== '' && sk.category !== cat) {
                    ok = false;
                }
                if (lvl !== '' && sk.level !== lvl) {
                    ok = false;
                }
                if (ok) {
                    match = true;
                }
            }
        }
        if (!match) {
            continue;
        }

        count++;
        var rating = getRating(u.id);
        var ratingHtml = '<small class="text-secondary">لسه مفيش تقييم</small>';
        if (rating !== 0) {
            ratingHtml = `<span class="star">★</span> ${rating}`;
        }

        html += `<div class="col-md-6 col-lg-4"><div class="card-soft p-3 h-100 hover-lift">
            <div class="d-flex align-items-center gap-3 mb-3">
                ${avatarHtml(u, '')}
                <div><h5 class="mb-0 fw-bold">${esc(u.name)}</h5>${ratingHtml}</div>
            </div>
            <p class="text-secondary small">${esc(u.bio)}</p>
            <div class="mb-2"><small class="text-secondary d-block">بيعلّم:</small>${skillPills(u.teach, '', 0)}</div>
            <div class="mb-3"><small class="text-secondary d-block">عايز يتعلم:</small>${skillPills(u.learn, 'learn', 0)}</div>
            <button class="btn btn-brand w-100" onclick="openRequestModal(${u.id}, '', '');">⇄ اطلب تبادل</button>
        </div></div>`;
    }

    if (html === '') {
        html = '<div class="col-12"><div class="card-soft p-4 text-center text-secondary">مفيش نتائج مطابقة.</div></div>';
    }
    document.getElementById('exploreList').innerHTML = html;
    document.getElementById('exploreCount').textContent = 'عدد النتائج: ' + count;
}

// ===================== طلب التبادل =====================
function openRequestModal(userId, hintType, hintSkill) {
    var me = currentUser();
    if (!me) {
        showMsg('سجّل دخولك الأول علشان تبعت طلب تبادل', 'warning');
        goAuth('login');
        return;
    }
    if (me.teach.length === 0) {
        showMsg('ضيف مهارة واحدة على الأقل تقدر تعلّمها من ملفك الشخصي', 'warning');
        showPage('profile');
        return;
    }
    var target = findUser(userId);
    if (target.teach.length === 0) {
        showMsg('المستخدم ده لسه مضافش مهارات للتعليم', 'warning');
        return;
    }

    document.getElementById('reqTargetId').value = userId;
    document.getElementById('reqTargetName').textContent = target.name;

    var offered = '';
    for (var i = 0; i < me.teach.length; i++) {
        offered += `<option value="${esc(me.teach[i].name)}">${esc(me.teach[i].name)}</option>`;
    }
    document.getElementById('reqOffered').innerHTML = offered;

    var requested = '';
    for (var j = 0; j < target.teach.length; j++) {
        requested += `<option value="${esc(target.teach[j].name)}">${esc(target.teach[j].name)}</option>`;
    }
    document.getElementById('reqRequested').innerHTML = requested;

    // اختيار تلقائي حسب البوست
    if (hintType === 'teach') {
        for (var a = 0; a < target.teach.length; a++) {
            if (target.teach[a].name === hintSkill) {
                document.getElementById('reqRequested').value = hintSkill;
            }
        }
    }
    if (hintType === 'learn') {
        for (var b = 0; b < me.teach.length; b++) {
            if (me.teach[b].name === hintSkill) {
                document.getElementById('reqOffered').value = hintSkill;
            }
        }
    }

    openModal('requestModal');
}

async function submitRequest() {
    var targetId = Number(document.getElementById('reqTargetId').value);
    var offered = document.getElementById('reqOffered').value;
    var requested = document.getElementById('reqRequested').value;

    if (!(await apiAction('/requests', 'POST', {
        receiverId: targetId,
        offeredSkill: offered,
        requestedSkill: requested
    }))) {
        return;
    }

    closeModal('requestModal');
    showMsg('تم إرسال الطلب ✅', 'success');
    updateNavbar();
}

// ===================== الملف الشخصي =====================
function renderProfile() {
    var me = currentUser();
    fillCategorySelect('skillCategory', false);

    var av = document.getElementById('profAvatar');
    av.textContent = me.name.charAt(0);
    av.style.background = COLORS[me.id % COLORS.length];

    var rating = getRating(me.id);
    if (rating === 0) {
        document.getElementById('profRating').innerHTML = '<small class="text-secondary">لسه مفيش تقييمات</small>';
    } else {
        document.getElementById('profRating').innerHTML = stars(Math.round(rating)) + ' <b>' + rating + '</b>';
    }

    document.getElementById('profName').value = me.name;
    document.getElementById('profEmail').value = me.email;
    document.getElementById('profBio').value = me.bio;

    var teachHtml = '';
    for (var i = 0; i < me.teach.length; i++) {
        teachHtml += `<div class="item-row d-flex justify-content-between align-items-center">
            <div><b>${esc(me.teach[i].name)}</b> <span class="pill">${esc(me.teach[i].category)}</span> <span class="pill gray">${levelText(me.teach[i].level)}</span></div>
            <div><button class="btn btn-soft btn-sm" onclick="openEditSkill('teach', ${i});">✏️</button>
            <button class="btn btn-outline-danger btn-sm rounded-3" onclick="deleteSkill('teach', ${i});">🗑</button></div></div>`;
    }
    if (teachHtml === '') {
        teachHtml = '<p class="text-secondary mb-0">لسه مضفتش مهارات.</p>';
    }
    document.getElementById('teachList').innerHTML = teachHtml;

    var learnHtml = '';
    for (var j = 0; j < me.learn.length; j++) {
        learnHtml += `<div class="item-row d-flex justify-content-between align-items-center">
            <div><b>${esc(me.learn[j].name)}</b> <span class="pill learn">${esc(me.learn[j].category)}</span> <span class="pill gray">${levelText(me.learn[j].level)}</span></div>
            <div><button class="btn btn-soft btn-sm" onclick="openEditSkill('learn', ${j});">✏️</button>
            <button class="btn btn-outline-danger btn-sm rounded-3" onclick="deleteSkill('learn', ${j});">🗑</button></div></div>`;
    }
    if (learnHtml === '') {
        learnHtml = '<p class="text-secondary mb-0">لسه مضفتش مهارات.</p>';
    }
    document.getElementById('learnList').innerHTML = learnHtml;

    var reviews = getData(KEY_REVIEWS);
    var revHtml = '';
    for (var k = 0; k < reviews.length; k++) {
        if (reviews[k].revieweeId === me.id) {
            revHtml += `<div class="item-row">${stars(reviews[k].rating)} <b>${esc(userName(reviews[k].reviewerId))}</b><br><small>${esc(reviews[k].comment)}</small></div>`;
        }
    }
    if (revHtml === '') {
        revHtml = '<p class="text-secondary mb-0">لسه مفيش تقييمات.</p>';
    }
    document.getElementById('profReviews').innerHTML = revHtml;
}

async function saveProfile() {
    var name = document.getElementById('profName').value.trim();
    if (name === '') {
        showMsg('الاسم مطلوب', 'danger');
        return;
    }
    if (await apiAction('/users/me', 'PATCH', {
        name: name,
        bio: document.getElementById('profBio').value.trim()
    })) {
        showMsg('تم حفظ الملف الشخصي ✅', 'success');
    }
}

async function addSkill() {
    var name = document.getElementById('skillName').value.trim();
    var type = document.getElementById('skillType').value;
    var category = document.getElementById('skillCategory').value;
    var level = document.getElementById('skillLevel').value;

    if (name === '') {
        showMsg('اكتب اسم المهارة', 'danger');
        return;
    }

    if (!(await apiAction('/users/me/skills', 'POST', {
        type: type,
        skill: { name: name, category: category, level: level }
    }))) {
        return;
    }
    document.getElementById('skillName').value = '';
    showMsg('تمت إضافة المهارة ✅', 'success');
}

function openEditSkill(type, index) {
    var me = currentUser();
    var list = me.teach;
    if (type === 'learn') {
        list = me.learn;
    }
    fillCategorySelect('editSkillCategory', false);
    document.getElementById('editSkillType').value = type;
    document.getElementById('editSkillIndex').value = index;
    document.getElementById('editSkillName').value = list[index].name;
    document.getElementById('editSkillCategory').value = list[index].category;
    document.getElementById('editSkillLevel').value = list[index].level;
    openModal('editSkillModal');
}

async function saveEditSkill() {
    var type = document.getElementById('editSkillType').value;
    var index = Number(document.getElementById('editSkillIndex').value);
    var name = document.getElementById('editSkillName').value.trim();

    if (name === '') {
        showMsg('اكتب اسم المهارة', 'danger');
        return;
    }

    if (!(await apiAction('/users/me/skills/' + type + '/' + index, 'PATCH', {
        skill: {
            name: name,
            category: document.getElementById('editSkillCategory').value,
            level: document.getElementById('editSkillLevel').value
        }
    }))) {
        return;
    }
    closeModal('editSkillModal');
    showMsg('تم تعديل المهارة ✅', 'success');
}

function deleteSkill(type, index) {
    askConfirm('هتمسح المهارة دي؟', async function () {
        if (await apiAction('/users/me/skills/' + type + '/' + index, 'DELETE')) {
            showMsg('تم حذف المهارة', 'info');
        }
    });
}

// ===================== الطلبات =====================
function setReqTab(name) {
    var names = ['incoming', 'sent'];
    for (var i = 0; i < names.length; i++) {
        var btn = document.getElementById('reqTab-' + names[i]);
        var box = document.getElementById(names[i] + 'List');
        if (names[i] === name) {
            btn.classList.add('active');
            box.classList.remove('d-none');
        } else {
            btn.classList.remove('active');
            box.classList.add('d-none');
        }
    }
}

function renderRequests() {
    var me = currentUser();
    var requests = getData(KEY_REQUESTS);
    var incomingHtml = '';
    var sentHtml = '';
    var pending = 0;

    for (var i = requests.length - 1; i >= 0; i--) {
        var r = requests[i];

        if (r.receiverId === me.id) {
            var buttons = '';
            if (r.status === 'pending') {
                pending++;
                buttons = `<button class="btn btn-success btn-sm" onclick="respondRequest(${r.id}, 'accepted');">قبول</button>
                        <button class="btn btn-danger btn-sm" onclick="respondRequest(${r.id}, 'rejected');">رفض</button>`;
            } else if (r.status === 'accepted' && !sessionForRequest(r.id)) {
                buttons = `<button class="btn btn-brand btn-sm" onclick="openSessionModal(${r.id});">تحديد موعد الجلسة</button>`;
            }
            incomingHtml += `<div class="item-row d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div><b>${esc(userName(r.senderId))}</b> بيعرض <span class="pill">${esc(r.offeredSkill)}</span> مقابل <span class="pill learn">${esc(r.requestedSkill)}</span><br>
                <small class="text-secondary">${esc(r.createdAt)}</small> ${statusBadge(r.status)}</div>
                <div class="d-flex gap-1">${buttons}</div></div>`;
        }

        if (r.senderId === me.id) {
            var sbuttons = '';
            if (r.status === 'pending') {
                sbuttons = `<button class="btn btn-outline-danger btn-sm rounded-3" onclick="cancelRequest(${r.id});">إلغاء الطلب</button>`;
            } else if (r.status === 'accepted' && !sessionForRequest(r.id)) {
                sbuttons = `<button class="btn btn-brand btn-sm" onclick="openSessionModal(${r.id});">تحديد موعد الجلسة</button>`;
            }
            sentHtml += `<div class="item-row d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>إلى <b>${esc(userName(r.receiverId))}</b>: هقدّم <span class="pill">${esc(r.offeredSkill)}</span> وهتعلّم <span class="pill learn">${esc(r.requestedSkill)}</span><br>
                <small class="text-secondary">${esc(r.createdAt)}</small> ${statusBadge(r.status)}</div>
                <div class="d-flex gap-1">${sbuttons}</div></div>`;
        }
    }

    if (incomingHtml === '') {
        incomingHtml = '<div class="card-soft p-4 text-center text-secondary">مفيش طلبات واردة.</div>';
    }
    if (sentHtml === '') {
        sentHtml = '<div class="card-soft p-4 text-center text-secondary">لسه ما بعتش أي طلبات.</div>';
    }
    document.getElementById('incomingList').innerHTML = incomingHtml;
    document.getElementById('sentList').innerHTML = sentHtml;
    document.getElementById('incomingCount').textContent = pending;
}

async function respondRequest(id, status) {
    if (await apiAction('/requests/' + id, 'PATCH', { status: status })) {
        showMsg('تم تحديث حالة الطلب', 'success');
    }
}

async function cancelRequest(id) {
    if (await apiAction('/requests/' + id, 'PATCH', { status: 'cancelled' })) {
        showMsg('تم إلغاء الطلب', 'info');
    }
}

// ===================== الجلسات =====================
function openSessionModal(requestId) {
    document.getElementById('sessRequestId').value = requestId;
    document.getElementById('sessDate').value = '';
    document.getElementById('sessTime').value = '';
    openModal('sessionModal');
}
//defect
async function submitSession() {
    var requestId = Number(document.getElementById('sessRequestId').value);
    var date = document.getElementById('sessDate').value;
    var time = document.getElementById('sessTime').value;

    if (date === '' || time === '') {
        showMsg('حدد التاريخ والوقت', 'danger');
        return;
    }
    if (isPastSession(date, time)) {
        showMsg('مينفعش تختار تاريخ قديم', 'danger');
        return;
    }

    if (!(await apiAction('/sessions', 'POST', {
        requestId: requestId,
        date: date,
        time: time
    }))) {
        return;
    }
    closeModal('sessionModal');
    showMsg('تم حفظ موعد الجلسة 📅', 'success');
}

function renderSessions() {
    var me = currentUser();
    var sessions = getData(KEY_SESSIONS);
    var reviews = getData(KEY_REVIEWS);
    var html = '';

    for (var i = sessions.length - 1; i >= 0; i--) {
        var s = sessions[i];
        var req = findRequest(s.requestId);
        if (!req) {
            continue;
        }
        if (req.senderId !== me.id && req.receiverId !== me.id) {
            continue;
        }

        var otherId = req.senderId;
        if (req.senderId === me.id) {
            otherId = req.receiverId;
        }

        var buttons = '';
        if (s.status === 'scheduled') {
            buttons = `<button class="btn btn-success btn-sm" onclick="setSessionStatus(${s.id}, 'completed');">تمت الجلسة</button>
                    <button class="btn btn-outline-danger btn-sm rounded-3" onclick="setSessionStatus(${s.id}, 'cancelled');">إلغاء</button>`;
        } else if (s.status === 'completed') {
            var reviewed = false;
            for (var j = 0; j < reviews.length; j++) {
                if (reviews[j].sessionId === s.id && reviews[j].reviewerId === me.id) {
                    reviewed = true;
                }
            }
            if (reviewed) {
                buttons = '<span class="text-success small">✔ تم التقييم</span>';
            } else {
                buttons = `<button class="btn btn-warning btn-sm" onclick="openReviewModal(${s.id});">⭐ أضف تقييم</button>`;
            }
        }

        html += `<div class="item-row d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div><b>${esc(userName(otherId))}</b> — 📅 ${esc(s.date)} 🕒 ${esc(s.time)}<br>
            <small class="text-secondary">${esc(req.offeredSkill)} ⇄ ${esc(req.requestedSkill)}</small> ${statusBadge(s.status)}</div>
            <div class="d-flex gap-1">${buttons}</div></div>`;
    }

    if (html === '') {
        html = '<div class="card-soft p-4 text-center text-secondary">مفيش جلسات لسه. بعد قبول طلب تبادل، حدد موعد الجلسة من صفحة الطلبات.</div>';
    }
    document.getElementById('sessionsList').innerHTML = html;
}

async function setSessionStatus(id, status) {
    if (await apiAction('/sessions/' + id, 'PATCH', { status: status })) {
        showMsg('تم تحديث حالة الجلسة', 'success');
    }
}

// ===================== التقييمات =====================
function openReviewModal(sessionId) {
    document.getElementById('revSessionId').value = sessionId;
    document.getElementById('revComment').value = '';
    document.getElementById('revRating').value = '5';
    openModal('reviewModal');
}

async function submitReview() {
    var sessionId = Number(document.getElementById('revSessionId').value);
    var rating = Number(document.getElementById('revRating').value);
    var comment = document.getElementById('revComment').value.trim();

    if (!(await apiAction('/reviews', 'POST', {
        sessionId: sessionId,
        rating: rating,
        comment: comment
    }))) {
        return;
    }
    closeModal('reviewModal');
    showMsg('شكرًا على تقييمك ⭐', 'success');
}

// ===================== الإشعارات =====================
function renderNotifications() {
    var me = currentUser();
    var notifs = getData(KEY_NOTIFS);
    var html = '';

    for (var i = notifs.length - 1; i >= 0; i--) {
        if (notifs[i].userId === me.id) {
            var cls = '';
            if (notifs[i].isRead === false) {
                cls = 'notif-unread';
            }
            html += `<div class="item-row ${cls}">🔔 ${esc(notifs[i].message)}<br><small class="text-secondary">${esc(notifs[i].createdAt)}</small></div>`;
        }
    }
    if (html === '') {
        html = '<div class="card-soft p-4 text-center text-secondary">مفيش إشعارات.</div>';
    }
    document.getElementById('notifList').innerHTML = html;
}

async function markAllRead() {
    if (await apiAction('/notifications/read', 'PATCH', {})) {
        renderNotifications();
    }
}

// ===================== الأدمن =====================
function renderAdmin() {
    var users = getData(KEY_USERS);
    var skillsCount = 0;
    var rows = '';

    for (var i = 0; i < users.length; i++) {
        skillsCount = skillsCount + users[i].teach.length + users[i].learn.length;
        var btn = '<span class="badge bg-danger">Admin</span>';
        if (users[i].role !== 'admin') {
            btn = `<button class="btn btn-outline-danger btn-sm rounded-3" onclick="deleteUser(${users[i].id});">🗑</button>`;
        }
        rows += `<tr><td>${esc(users[i].name)}</td><td dir="ltr">${esc(users[i].email)}</td><td>${users[i].teach.length + users[i].learn.length}</td><td>${btn}</td></tr>`;
    }
    document.getElementById('admUsersTable').innerHTML = rows;
    document.getElementById('admUsers').textContent = users.length;
    document.getElementById('admSkills').textContent = skillsCount;
    document.getElementById('admRequests').textContent = getData(KEY_REQUESTS).length;
    document.getElementById('admSessions').textContent = getData(KEY_SESSIONS).length;

    var cats = getData(KEY_CATEGORIES);
    var catHtml = '';
    for (var j = 0; j < cats.length; j++) {
        catHtml += `<li class="list-group-item d-flex justify-content-between align-items-center">${esc(cats[j].name)}
            <button class="btn btn-outline-danger btn-sm rounded-3" onclick="deleteCategory(${cats[j].id});">✕</button></li>`;
    }
    document.getElementById('admCategories').innerHTML = catHtml;

    var posts = getData(KEY_POSTS);
    var postHtml = '';
    for (var k = posts.length - 1; k >= 0; k--) {
        postHtml += `<div class="item-row d-flex justify-content-between align-items-center gap-2">
            <div><b>${esc(userName(posts[k].userId))}</b> — ${esc(posts[k].skill)}<br><small class="text-secondary">${esc(posts[k].text)}</small></div>
            <button class="btn btn-outline-danger btn-sm rounded-3" onclick="deletePost(${posts[k].id});">🗑</button></div>`;
    }
    if (postHtml === '') {
        postHtml = '<p class="text-secondary mb-0">مفيش منشورات.</p>';
    }
    document.getElementById('admPosts').innerHTML = postHtml;

    var requests = getData(KEY_REQUESTS);
    var requestsHtml = '';
    for (var r = requests.length - 1; r >= 0; r--) {
        var request = requests[r];
        requestsHtml += `<div class="item-row d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div><b>${esc(userName(request.senderId))}</b> ⇄ <b>${esc(userName(request.receiverId))}</b><br>
            <small>${esc(request.offeredSkill)} مقابل ${esc(request.requestedSkill)}</small><br>
            <small class="text-secondary">${esc(request.createdAt)}</small></div>
            ${statusBadge(request.status)}</div>`;
    }
    if (requestsHtml === '') {
        requestsHtml = '<p class="text-secondary mb-0">لا توجد طلبات تبادل حتى الآن.</p>';
    }
    document.getElementById('admRequestsList').innerHTML = requestsHtml;

    var sessions = getData(KEY_SESSIONS);
    var sessionsHtml = '';
    for (var s = sessions.length - 1; s >= 0; s--) {
        var session = sessions[s];
        var sessionRequest = findRequest(session.requestId);
        if (!sessionRequest) {
            continue;
        }
        sessionsHtml += `<div class="item-row d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div><b>${esc(userName(sessionRequest.senderId))}</b> ⇄ <b>${esc(userName(sessionRequest.receiverId))}</b><br>
            <small>${esc(sessionRequest.offeredSkill)} مقابل ${esc(sessionRequest.requestedSkill)}</small><br>
            <small class="text-secondary">📅 ${esc(session.date)} — 🕒 ${esc(session.time)}</small></div>
            ${statusBadge(session.status)}</div>`;
    }
    if (sessionsHtml === '') {
        sessionsHtml = '<p class="text-secondary mb-0">لا توجد جلسات مجدولة حتى الآن.</p>';
    }
    document.getElementById('admSessionsList').innerHTML = sessionsHtml;
}

function deleteUser(id) {
    askConfirm('هتمسح المستخدم ده وكل طلباته ومنشوراته؟', async function () {
        if (await apiAction('/admin/users/' + id, 'DELETE')) {
            showMsg('تم حذف المستخدم', 'info');
        }
    });
}

async function addCategory() {
    var name = document.getElementById('newCategory').value.trim();
    if (name === '') {
        showMsg('اكتب اسم التصنيف', 'danger');
        return;
    }
    if (await apiAction('/categories', 'POST', { name: name })) {
        document.getElementById('newCategory').value = '';
    }
}

async function deleteCategory(id) {
    if (await apiAction('/categories/' + id, 'DELETE')) {
        showMsg('تم حذف التصنيف', 'info');
    }
}

// ===================== تشغيل الموقع =====================
async function initializeApp() {
    try {
        await refreshBootstrap();
    } catch (error) {
        showMsg(error.message || 'تعذر تحميل بيانات المنصة', 'danger');
    }
    showPage('home');
}

initializeApp();