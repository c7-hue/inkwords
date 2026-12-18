<template>
  <!-- 官网·登录（Figma 25 画板）：顶栏无按钮版 + 400x480 登录卡 -->
  <div class="login-page">
    <SiteHeader />

    <div class="login-page__stage">
      <div class="login-card">
        <img class="login-card__logo" src="@/assets/logo.png" alt="墨语" />
        <div class="login-card__title">欢迎回来</div>
        <div class="login-card__sub">登录你的墨语创作账号</div>

        <input v-model="user.name" class="login-card__input" placeholder="请输入用户名" />
        <input v-model="user.psw" class="login-card__input" type="password"
          placeholder="请输入密码" @keyup.enter="submit" />

        <div class="login-card__forgot" @click="forgot">忘记密码？</div>

        <button class="login-card__btn" @click="submit">登录</button>

        <div class="login-card__guide">
          <span class="login-card__guide-text">没有账号？</span>
          <span class="login-card__guide-link" @click="router.push('/register')">立即注册 →</span>
        </div>
      </div>
    </div>

    <footer class="login-page__footer">墨语 · 图文内容创作与分享平台</footer>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { loginApi } from '../api'
import { useRouter } from 'vue-router'
import { useUserStore } from '../store/user'
import { YkMessage } from '@yike-design/ui'
import SiteHeader from '../components/site/SiteHeader.vue'
import type { ApiResponse, LoginRequest, LoginUser } from '../api/types'

const userStore = useUserStore()
const router = useRouter()

// 用户
const user = ref({
  name: '',
  psw: '',
})

// 忘记密码：暂无自助重置通道，引导联系管理员
const forgot = () => {
  YkMessage({ message: '请联系管理员重置密码', type: 'info' })
}

// 提交
const submit = () => {
  if(user.value.name && user.value.psw){
    const data: LoginRequest = {
      name:user.value.name,
      psw:user.value.psw,
    }
    loginApi(data).then((res: ApiResponse<LoginUser>)=>{
      if(res && res.code == 200 && res.data){
        // 保存用户信息到store（含角色）
        userStore.setUser(res.data)
        // 按角色分流：管理员进独立管理后台，普通用户进社区信息流
        const role = res.data.role || 0
        const fallback = role === 1 ? '/admin' : '/feed'
        const redirect = typeof router.currentRoute.value.query.redirect === 'string'
          ? router.currentRoute.value.query.redirect
          : fallback
        // 社区板块路由：普通用户可直达登录前想去的页面
        const communityPrefixes = ['/feed', '/note', '/noteedit', '/mynotes', '/favorites', '/follow', '/messages', '/profile', '/archive']
        const isCommunityPath = communityPrefixes.some((p) => redirect === p || redirect.startsWith(p + '?'))
        // 普通用户不允许被 redirect 带进后台路由
        if(role === 0 && !isCommunityPath){
          router.push('/feed')
        }else{
          router.push(redirect)
        }
      }else if(res && res.code == 401){
        // 用户不存在，跳转到注册页面
        YkMessage({message: '用户不存在，请先注册',type: 'error',})
        router.push('/register')
      }else if(res && res.code == 403){
        // 账号被封禁
        YkMessage({message: res.message || '账号已被封禁，请联系管理员',type: 'error',})
      }else if(res && res.code == 400){
        // 密码错误
        YkMessage({message: '密码错误',type: 'error',})
      }else{
        YkMessage({message: '登录失败，请稍后重试',type: 'error',})
      }
    }).catch(()=>{
      YkMessage({message: '网络错误，请检查网络连接',type: 'error',})
    })
  }else{
    YkMessage({message: '输入不完整',type: 'warning',})
  }
}
</script>

<style lang="less" scoped>
@site-blue: #2B5AED;
@site-ink: #1E2025;
@site-sub: #6b707a;

.login-page {
  background: #f8f9fc;
  min-height: 100vh;
  display: flex;
  flex-direction: column;

  &__stage {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 40px 0;
  }

  &__footer {
    padding: 20px 0 30px;
    text-align: center;
    font-size: 15px;
    color: @site-sub;
  }
}

.login-card {
  width: 400px;
  min-height: 480px;
  background: #fff;
  border-radius: 20px;
  padding: 44px 40px 36px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;

  &__logo {
    width: 48px;
    height: 48px;
    border-radius: 10px;
  }

  &__title {
    margin-top: 20px;
    font-size: 22px;
    font-weight: 700;
    color: @site-ink;
  }

  &__sub {
    margin-top: 6px;
    font-size: 15px;
    color: @site-sub;
  }

  &__input {
    width: 320px;
    height: 44px;
    border: none;
    outline: none;
    border-radius: 10px;
    background: #f5f6f8;
    padding: 0 16px;
    box-sizing: border-box;
    font-size: 15px;
    color: @site-ink;
    margin-top: 16px;

    &:first-of-type { margin-top: 32px; }

    &::placeholder { color: @site-sub; }

    &:focus { box-shadow: 0 0 0 2px fade(@site-blue, 30%); }
  }

  &__forgot {
    align-self: flex-end;
    margin-top: 12px;
    font-size: 14px;
    color: @site-blue;
    cursor: pointer;

    &:hover { text-decoration: underline; }
  }

  &__btn {
    margin-top: 14px;
    width: 320px;
    height: 44px;
    border: none;
    border-radius: 10px;
    background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
    color: #fff;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: 8px;
    text-indent: 8px;
    cursor: pointer;

    &:hover { opacity: 0.92; }
  }

  &__guide {
    margin-top: 32px;
    display: flex;
    gap: 15px;
    font-size: 15px;
  }

  &__guide-text { color: @site-sub; }

  &__guide-link {
    color: @site-blue;
    font-weight: 600;
    cursor: pointer;

    &:hover { text-decoration: underline; }
  }
}
</style>
