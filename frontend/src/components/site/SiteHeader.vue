<template>
  <!-- 官网顶栏（Figma 00/21-26 共用）：logo + 五菜单 + 登录/免费注册；登录/注册页不显示右侧按钮 -->
  <header class="site-header">
    <div class="site-header__inner">
      <div class="site-header__brand" @click="router.push('/')">
        <img class="site-header__logo" src="@/assets/logo.png" alt="墨语" />
        <span class="site-header__name">墨语</span>
      </div>

      <nav class="site-header__nav">
        <router-link v-for="m in menus" :key="m.path" :to="m.path"
          class="site-header__menu" :class="{ 'site-header__menu--on': isOn(m.path) }">
          {{ m.name }}
          <span class="site-header__underline" v-if="isOn(m.path)"></span>
        </router-link>
      </nav>

      <div class="site-header__actions" v-if="!hideActions">
        <template v-if="!authed">
          <button class="site-header__login" @click="router.push('/login')">登录</button>
          <button class="site-header__register" @click="router.push('/register')">免费注册</button>
        </template>
        <button v-else class="site-header__register" @click="router.push('/feed')">进入社区 →</button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isAuthenticated } from '../../utils/auth'

const route = useRoute()
const router = useRouter()

// 设计稿菜单五项（当前项蓝色 Medium + 3px 下划线）
const menus = [
  { name: '首页', path: '/' },
  { name: '产品功能', path: '/features' },
  { name: '社区精选', path: '/explore' },
  { name: '帮助中心', path: '/help' },
  { name: '关于我们', path: '/about' },
]

const isOn = (p: string) => route.path === p
const authed = computed(() => isAuthenticated())
// 登录/注册页：设计稿顶栏没有右侧按钮
const hideActions = computed(() => route.path === '/login' || route.path === '/register')
</script>

<style lang="less" scoped>
@site-blue: #2B5AED;
@site-ink: #1E2025;
@site-menu: #595E6B;

.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(248, 249, 252, 0.92);
  backdrop-filter: blur(8px);

  &__inner {
    max-width: 1440px;
    margin: 0 auto;
    height: 72px;
    padding: 0 64px;
    display: flex;
    align-items: center;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
  }

  &__logo {
    width: 36px;
    height: 36px;
    border-radius: 8px;
  }

  &__name {
    font-size: 22px;
    font-weight: 700;
    color: @site-ink;
  }

  &__nav {
    flex: 1;
    display: flex;
    justify-content: center;
    gap: 40px;
  }

  &__menu {
    position: relative;
    font-size: 17px;
    color: @site-menu;
    text-decoration: none;
    padding: 6px 0;

    &:hover { color: @site-blue; }

    &--on {
      color: @site-blue;
      font-weight: 500;
    }
  }

  &__underline {
    position: absolute;
    left: 0;
    right: 0;
    bottom: -2px;
    height: 3px;
    border-radius: 1.5px;
    background: @site-blue;
  }

  &__actions {
    display: flex;
    gap: 16px;
    align-items: center;
  }

  &__login {
    width: 96px;
    height: 40px;
    border-radius: 20px;
    border: 1px solid @site-blue;
    background: #fff;
    color: @site-blue;
    font-size: 17px;
    font-weight: 500;
    cursor: pointer;

    &:hover { background: fade(@site-blue, 6%); }
  }

  &__register {
    min-width: 112px;
    height: 40px;
    padding: 0 20px;
    border-radius: 20px;
    border: none;
    background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
    color: #fff;
    font-size: 17px;
    font-weight: 500;
    cursor: pointer;

    &:hover { opacity: 0.92; }
  }

  // 2026-12-17 移动端适配（修 C-01 横向溢出）：窄屏收缩内边距与按钮，导航先隐藏（抽屉菜单列入迭代）
  @media (max-width: 768px) {
    &__inner { padding: 0 16px; height: 56px; }
    &__nav { display: none; }
    &__logo { width: 28px; height: 28px; }
    &__name { font-size: 18px; }
    &__actions { gap: 8px; margin-left: auto; }
    &__login { width: 72px; height: 34px; font-size: 14px; border-radius: 17px; }
    &__register { min-width: 0; height: 34px; padding: 0 14px; font-size: 14px; border-radius: 17px; }
  }
}
</style>
