import { createRouter, createWebHistory } from 'vue-router'
import IndexView from '../views/IndexView.vue'
import { isAuthenticated } from '../utils/auth'

// 管理员守卫：读 localStorage 登录态的角色（pinia 在路由首跳时尚未安装）
const isAdmin = () => {
  try {
    const raw = localStorage.getItem('user')
    if (!raw) return false
    const value = JSON.parse(raw)
    return !!value && Number(value.role) === 1 && typeof value.token === 'string'
  } catch {
    return false
  }
}

const routes = [
  // 登录/注册：独立全屏页，不挂侧栏
  { path: '/login', component: () => import('../views/Login.vue') },
  { path: '/register', component: () => import('../views/Register.vue') },
  // ==================== 官网（未登录可访问，验收第一站） ====================
  // 精确命中 '/' 时官网优先（先声明先匹配）；已登录用户也可浏览，顶栏变为「进入社区」
  { path: '/', component: () => import('../views/site/SiteHomeView.vue') },
  { path: '/features', component: () => import('../views/site/SiteFeaturesView.vue') },
  { path: '/explore', component: () => import('../views/site/SiteExploreView.vue') },
  { path: '/help', component: () => import('../views/site/SiteHelpView.vue') },
  { path: '/about', component: () => import('../views/site/SiteAboutView.vue') },
  {
    path: '/',
    component: IndexView,
    children: [
      { path: '/overview', component: () => import('../views/OverView.vue') },
      // 本地文件能力已并入「图片管理」（14 画板），旧路径兜底重定向
      { path: '/localfile', redirect: '/gallery' },
      { path: '/article', component: () => import('../views/ArticleView.vue') },
      { path: '/gallery', component: () => import('../views/GalleryView.vue') },
      { path: '/diary', component: () => import('../views/DiaryView.vue') },
      // 管理页已迁入独立后台 /admin，旧路径兜底重定向
      { path: '/audit', redirect: '/admin/audit' },
      { path: '/useradmin', redirect: '/admin/users' },
      // 个人设置（原模板的"系统设置/关于页面"没有真实功能，已换成账号资料页）
      { path: '/settings', component: () => import('../views/SettingsView.vue') },
      { path: '/setting', redirect: '/settings' },
      // 社区板块（左侧菜单统一入口）
      { path: '/feed', component: () => import('../views/user/FeedView.vue') },
      { path: '/noteedit', component: () => import('../views/user/UserNoteEdit.vue') },
      { path: '/note', component: () => import('../views/user/NoteDetailView.vue') },
      { path: '/mynotes', component: () => import('../views/user/MyNotesView.vue') },
      // 创作中心二级：我的草稿
      { path: '/drafts', component: () => import('../views/user/MyDraftsView.vue') },
      { path: '/favorites', component: () => import('../views/user/MyFavoritesView.vue') },
      { path: '/follow', component: () => import('../views/user/FollowView.vue') },
      { path: '/messages', component: () => import('../views/user/MessagesView.vue') },
      { path: '/profile', component: () => import('../views/user/UserProfileView.vue') },
      { path: '/archive', component: () => import('../views/user/ArchiveView.vue') },
      // 旧 /user/* 路径兜底重定向
      { path: '/user', redirect: '/feed' },
      { path: '/user/feed', redirect: '/feed' },
      { path: '/user/edit', redirect: '/noteedit' },
      { path: '/user/note', redirect: '/note' },
      { path: '/user/mynotes', redirect: '/mynotes' },
      { path: '/user/drafts', redirect: '/drafts' },
      { path: '/user/favorites', redirect: '/favorites' },
      { path: '/user/follow', redirect: '/follow' },
      { path: '/user/messages', redirect: '/messages' },
      { path: '/user/profile', redirect: '/profile' },
      { path: '/user/archive', redirect: '/archive' },
    ],
  },
  { path: '/editgallery', component: () => import('../views/EditGallery.vue') },
  { path: '/editdiary', component: () => import('../views/EditDiary.vue') },
  { path: '/editarticle', component: () => import('../views/EditArticle.vue') },
  // ==================== 独立管理后台 ====================
  {
    path: '/admin',
    component: () => import('../views/AdminLayout.vue'),
    // 非管理员直接回信息流（vue-router 4 的守卫支持直接返回目标地址）
    beforeEnter: () => {
      if (!isAdmin()) return '/feed'
      return true
    },
    children: [
      { path: '', redirect: '/admin/overview' },
      { path: 'overview', component: () => import('../views/AdminOverview.vue') },
      { path: 'audit', component: () => import('../views/AuditView.vue') },
      { path: 'users', component: () => import('../views/UserAdminView.vue') },
      { path: 'comments', component: () => import('../views/AdminCommentView.vue') },
      { path: 'dms', component: () => import('../views/AdminDmView.vue') },
      // 旧后台"系统设置"入口兜底：跳个人设置
      { path: 'setting', redirect: '/settings' },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// 未登录也可访问的公开路径：官网五页 + 登录/注册
const publicPaths = ['/', '/features', '/explore', '/help', '/about', '/login', '/register']

router.beforeEach((to, from, next) => {
  if (to.matched.length === 0) {
    next(from.fullPath || '/')
    return
  }

  if (publicPaths.includes(to.path)) {
    next()
    return
  }

  if (isAuthenticated()) {
    next()
    return
  }

  next({ path: '/login', query: { redirect: to.fullPath } })
})

// 访问埋点：每次页面跳转记一条真实访问记录（游客也记，失败静默）
router.afterEach((to) => {
  import('../api/community')
    .then(({ recordVisitApi }) => recordVisitApi({ position: to.fullPath } as object))
    .catch(() => {})
})

export default router
