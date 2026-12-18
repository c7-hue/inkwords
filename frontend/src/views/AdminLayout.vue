<template>
  <div class="admin-layout">
    <!-- 管理后台侧边栏：与前台 SidebarNav 同款骨架（徽标 + 菜单 + 用户卡） -->
    <aside class="admin-side">
      <div class="admin-side__brand" @click="router.push('/feed')" title="返回前台">
        <img class="admin-side__logo" src="../assets/logo.png" alt="墨语" />
        <span class="admin-side__brand-name">墨语 · 管理后台</span>
      </div>

      <nav class="admin-side__navs">
        <router-link v-for="m in menus" :key="m.path" :to="m.path" class="admin-side__nav" active-class="admin-side__nav--active">
          <yk-space align="center" size="m">
            <component :is="m.icon"/>
            <yk-text>{{ m.name }}</yk-text>
          </yk-space>
        </router-link>
        <div class="admin-side__divider"></div>
        <router-link to="/feed" class="admin-side__nav">
          <yk-space align="center" size="m">
            <IconHomepageFill/>
            <yk-text>返回前台</yk-text>
          </yk-space>
        </router-link>
      </nav>

      <div class="admin-side__user">
        <div class="admin-side__user-card">
          <yk-avatar v-if="userStore.avatar" :img-url="avatarFullUrl"></yk-avatar>
          <yk-avatar v-else>{{ (userStore.nickname || userStore.name || '管')[0] }}</yk-avatar>
          <div class="admin-side__user-meta">
            <p class="admin-side__user-name">{{ userStore.nickname || userStore.name }}</p>
            <p class="admin-side__user-role">管理员</p>
          </div>
        </div>
        <div class="admin-side__user-actions">
          <yk-theme />
          <yk-button type="outline" size="s" @click="logout">退出登录</yk-button>
        </div>
      </div>
    </aside>

    <div class="admin-layout__content">
      <router-view></router-view>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '../store/user';
import { clearStoredUser } from '../utils/auth';
import { baseUrl } from '@/utils/env';
import {
  IconHomepageFill,
  IconStatisticsFill,
  IconAuthenticationFill,
  IconGroupFill,
  IconCommentOutline,
  IconEmailFill,
} from '@yike-design/ui/es/components/svg-icon';

const router = useRouter();
const userStore = useUserStore();

// 头像完整地址（数据库存的是文件名，需拼上服务地址）
const avatarFullUrl = computed(() => `${baseUrl}/files/${userStore.avatar}`);

// 管理后台专属菜单（与前台侧边栏分离）
const menus = [
  { name: '数据总览', path: '/admin/overview', icon: IconStatisticsFill },
  { name: '内容审核', path: '/admin/audit', icon: IconAuthenticationFill },
  { name: '用户管理', path: '/admin/users', icon: IconGroupFill },
  { name: '评论管理', path: '/admin/comments', icon: IconCommentOutline },
  { name: '私信管理', path: '/admin/dms', icon: IconEmailFill },
];

// 退出系统(清空用户状态后再跳登录页)
const logout = () => {
  userStore.clearUser();
  clearStoredUser();
  router.push('/login');
};
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.admin-side {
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

  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 22px 16px 18px;
    cursor: pointer;
  }

  &__logo {
    // 奶牛猫 logo（assets/logo.png），与官网/前台侧栏同款
    width: 32px;
    height: 32px;
    border-radius: 8px;
    object-fit: cover;
    flex-shrink: 0;
  }

  // 设计稿 07 后台布局：单行「墨语 · 后台」15px Bold
  &__brand-name {
    font-size: 17px;
    font-weight: 700;
    color: @font-color-l;
    white-space: nowrap;
  }

  &__navs {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 12px;
    overflow-y: auto;
  }

  &__nav {
    position: relative;
    height: 40px;
    padding: 0 12px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    text-decoration: none;
    color: @font-color-s;

    .yk-icon {
      color: @font-color-ss;
      width: 16px;
      height: 16px;
    }
    &:hover {
      background: @bg-color-m;
    }

    // 设计稿：选中 = 蓝 8% 底 + 3x20 蓝竖条 + 蓝字 Bold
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

      .yk-icon { color: @moyu-blue; }
      .yk-text { color: @moyu-blue; }
    }
  }

  &__divider {
    height: 1px;
    background: @bg-color-m;
    margin: 8px 12px;
  }

  &__user {
    padding: 12px;
    border-top: 1px solid @bg-color-m;
  }

  &__user-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    border-radius: 10px;
    background: @bg-color-m;
  }

  &__user-meta {
    min-width: 0;
    line-height: 1.35;
  }

  &__user-name {
    font-size: 15px;
    font-weight: 600;
    color: @font-color-l;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__user-role {
    font-size: 12px;
    color: @font-color-ss;
  }

  &__user-actions {
    margin-top: 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
}

.admin-layout__content {
  padding-top: 24px;
  padding-left: 224px; // 侧栏 200px + 间隙 24px
  padding-right: 200px;
  padding-bottom: 200px;
}
</style>
