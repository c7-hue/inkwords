<template>
  <aside class="sidebar">
    <!-- 徽标区（点击回社区推荐） -->
    <div class="sidebar__brand" @click="router.push('/feed')" title="回到社区推荐">
      <img class="sidebar__logo" src="../../assets/logo.png" alt="墨语" />
      <span class="sidebar__brand-text">
        <span class="sidebar__brand-name">墨语</span>
        <span class="sidebar__brand-sub">图文创作社区</span>
      </span>
    </div>

    <!-- 一级菜单 -->
    <nav class="sidebar__nav">
      <router-link to="/feed" class="nav-item nav-item--l1" active-class="nav-item--active">
        社区推荐
      </router-link>

      <!-- 创作中心：展开/收起二级；处于任一二级页时自动展开并加粗（设计稿：父项只加粗黑字，选中态属于二级项） -->
      <button type="button" class="nav-item nav-item--l1 nav-item--cc"
        :class="{ 'nav-item--cc-on': ccActive }" @click="ccOpen = !ccOpen">
        创作中心
        <span class="nav-item__arrow" :class="{ 'nav-item__arrow--open': ccOpen }">▾</span>
      </button>
      <div class="nav-sub" v-show="ccOpen">
        <router-link v-for="s in ccItems" :key="s.path" :to="s.path"
          class="nav-item nav-item--l2" active-class="nav-item--active">
          {{ s.name }}
        </router-link>
      </div>

      <router-link to="/messages" class="nav-item nav-item--l1" active-class="nav-item--active">
        消息
        <span class="nav-item__badge" v-if="unread > 0" :title="`${unread} 条未读`"></span>
      </router-link>
      <router-link to="/profile" class="nav-item nav-item--l1" active-class="nav-item--active">
        个人主页
      </router-link>
    </nav>

    <!-- 底部用户卡 -->
    <div class="sidebar__user">
      <div class="user-card">
        <yk-avatar v-if="userStore.avatar" :img-url="avatarFullUrl"></yk-avatar>
        <yk-avatar v-else>{{ avatarInitial }}</yk-avatar>
        <div class="user-card__meta">
          <p class="user-card__name">{{ userStore.nickname || userStore.name }}</p>
          <p class="user-card__role">{{ userStore.role === 1 ? '管理员' : '普通用户' }}</p>
        </div>
      </div>
      <router-link v-if="userStore.role === 1" to="/admin" class="admin-entry">管理后台 →</router-link>
      <div class="user-actions">
        <yk-theme />
        <yk-button type="outline" size="s" @click="logout">退出登录</yk-button>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '../../store/user';
import { noticeUnreadApi } from '../../api/community';
import { getUserInfoApi } from '../../api/index';
import { isAuthenticated, clearStoredUser } from '../../utils/auth';
import { baseUrl } from '@/utils/env';

// 创作中心二级菜单（顺序即设计稿顺序）
const ccItems = [
  { name: '发布笔记', path: '/noteedit' },
  { name: '我的笔记', path: '/mynotes' },
  { name: '我的草稿', path: '/drafts' },
  { name: '数据档案', path: '/archive' },
  { name: '合集管理', path: '/diary' },
  { name: '图片管理', path: '/gallery' },
  { name: '账号设置', path: '/settings' },
];

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

// 处于任一二级页时：创作中心高亮并自动展开
const ccActive = computed(() => ccItems.some((i) => route.path === i.path || route.path.startsWith(i.path + '/')));
const ccOpen = ref(true);
watch(ccActive, (v) => { if (v) ccOpen.value = true }, { immediate: true });

// 头像（数据库存文件名，拼服务地址）；无头像用昵称/账号首字
const avatarFullUrl = computed(() => `${baseUrl}/files/${userStore.avatar}`);
const avatarInitial = computed(() => (userStore.nickname || userStore.name || '友')[0]);

// 消息未读红点：站内通知（赞/评论/关注）+ 私信合计（30s 轮询 + 切页即刷；未登录不请求）
const unread = ref(0);
let timer: number | undefined;
const loadUnread = () => {
  if (!isAuthenticated()) return;
  noticeUnreadApi({}).then((res: any) => {
    if (res && res.code === 200) unread.value = res.data.total || 0;
  }).catch(() => {});
};

// 用户卡资料同步（头像/昵称以服务端为准，未登录不请求）
const loadInfo = () => {
  if (!isAuthenticated()) return;
  getUserInfoApi({ token: userStore.token }).then((res: any) => {
    if (res && res.code === 200) {
      userStore.setUser({
        id: res.data.id,
        name: res.data.name,
        nickname: res.data.nickname,
        avatar: res.data.avatar,
        role: res.data.role,
      });
    }
  }).catch(() => {});
};

onMounted(() => {
  loadInfo();
  loadUnread();
  timer = window.setInterval(loadUnread, 30000);
});
watch(() => route.fullPath, loadUnread);
onUnmounted(() => { if (timer) window.clearInterval(timer); });

// 退出登录（清空状态后回登录页）
const logout = () => {
  userStore.clearUser();
  clearStoredUser();
  router.push('/login');
};
</script>

<style lang="less" scoped>
// 墨语蓝 / 主文字 / 浅灰底 / 红点 —— 与设计稿色值一致
@moyu-blue: #2B5AED;
@moyu-red: #FA5247;

.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 100;
  width: 200px;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: @bg-color-l;
  border-right: 1px solid @bg-color-m;

  // 2026-12-17 移动端适配（修 C-02 横向溢出）：窄屏先隐藏左侧栏（抽屉式菜单列入迭代）
  @media (max-width: 768px) {
    display: none;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 22px 16px 18px;
    cursor: pointer;
  }

  &__logo {
    // 奶牛猫 logo（assets/logo.png），与官网/登录页同款
    width: 36px;
    height: 36px;
    border-radius: 8px;
    object-fit: cover;
    flex-shrink: 0;
  }

  &__brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }

  &__brand-name {
    font-size: 20px;
    font-weight: 700;
    color: @font-color-l;
  }

  &__brand-sub {
    font-size: 12px;
    color: @font-color-ss;
  }

  &__nav {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 12px;
    overflow-y: auto;
  }
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  border-radius: 8px;
  text-decoration: none;
  border: none;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  text-align: left;

  &--l1 {
    height: 44px; // 设计稿一级项高 44
    padding: 0 12px;
    font-size: 16px;
    color: @font-color-s;
  }

  &--l2 {
    height: 36px; // 设计稿二级项高 36
    padding: 0 12px 0 28px; // 缩进一档（对齐设计稿 x=40）
    font-size: 15px;
    color: @font-color-s;
  }

  &--cc {
    font-weight: 700;
    color: @font-color-l;
  }

  // 处于任一二级页时：创作中心只加粗黑字（设计稿如此），选中底/竖条/蓝字属于二级项自己
  &--cc-on {
    font-weight: 700;
    color: @font-color-l;
  }

  &:hover {
    background: @bg-color-m;
  }

  // 选中态：蓝 8% 底 + 左缘蓝色竖条 + 蓝字加粗（对齐设计稿 176x36 底 #2b5aed@8% + 3x20 竖条）
  &--active {
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
    font-weight: 700;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 3px;
      height: 20px;
      border-radius: 2px;
      background: @moyu-blue;
    }
  }

  &__arrow {
    margin-left: 4px; // 设计稿：箭头紧跟「创作中心」文字
    font-size: 14px;
    color: @font-color-ss;
    transition: transform 0.2s;

    &--open {
      transform: rotate(180deg);
    }
  }

  // 未读红点：设计稿 8x8 纯红圆点（无数字），跟在「消息」文字后
  &__badge {
    margin-left: 6px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: @moyu-red;
    flex-shrink: 0;
  }
}

.nav-sub {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sidebar__user {
  padding: 12px;
  border-top: 1px solid @bg-color-m;
}

.user-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 10px;
  background: @bg-color-m;

  &__meta {
    min-width: 0;
    line-height: 1.35;
  }

  &__name {
    font-size: 15px;
    font-weight: 600;
    color: @font-color-l;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__role {
    font-size: 12px;
    color: @font-color-ss;
  }
}

.admin-entry {
  display: block;
  margin-top: 8px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 14px;
  color: @moyu-blue;
  text-decoration: none;
  text-align: center;
  border: 1px solid fade(@moyu-blue, 35%);

  &:hover {
    background: fade(@moyu-blue, 8%);
  }
}

.user-actions {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
