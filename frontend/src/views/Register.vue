<template>
  <!-- 官网·注册（Figma 26 画板）：顶栏无按钮版 + 400x600 注册卡 -->
  <div class="register-page">
    <SiteHeader />

    <div class="register-page__stage">
      <div class="register-card">
        <img class="register-card__logo" src="@/assets/logo.png" alt="墨语" />
        <div class="register-card__title">创建账号</div>
        <div class="register-card__sub">加入墨语，开始你的创作之旅</div>

        <input v-model="user.name" class="register-card__input" placeholder="用户名" />
        <input v-model="user.nickname" class="register-card__input" placeholder="昵称（不填则与用户名相同）" />
        <input v-model="user.psw" class="register-card__input" type="password" placeholder="密码（至少6位）" />
        <input v-model="user.psw2" class="register-card__input" type="password"
          placeholder="确认密码" @keyup.enter="submit" />

        <button class="register-card__btn" @click="submit">注册</button>

        <div class="register-card__guide">
          <span class="register-card__guide-text">已有账号？</span>
          <span class="register-card__guide-link" @click="router.push('/login')">直接登录 →</span>
        </div>

        <div class="register-card__agreement">注册即表示同意《用户协议》与《隐私政策》</div>
      </div>
    </div>

    <footer class="register-page__footer">墨语 · 图文内容创作与分享平台</footer>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { registerApi } from '../api'
import { useRouter } from 'vue-router'
import { useUserStore } from '../store/user'
import { YkMessage } from '@yike-design/ui'
import SiteHeader from '../components/site/SiteHeader.vue'
import type { ApiResponse, LoginUser } from '../api/types'

const router = useRouter()
const userStore = useUserStore()

// 用户
const user = ref({
  name: '',
  nickname: '',
  psw: '',
  psw2: '',
})
// 提交
const submit = () => {
  if(!user.value.name || !user.value.psw){
    YkMessage({ message: '请输入用户名和密码',type: 'warning'})
    return
  }
  if(user.value.psw.length < 6){
    YkMessage({ message: '密码至少6位',type: 'warning'})
    return
  }
  if(user.value.psw !== user.value.psw2){
    YkMessage({ message: '两次输入的密码不一致',type: 'warning'})
    return
  }
  const data = {
    name: user.value.name,
    password: user.value.psw,
    nickname: user.value.nickname,
  }
  registerApi(data).then((res: ApiResponse<LoginUser>)=>{
    if(res && res.code === 200 && res.data){
      // 注册成功即登录：后端已返回 token
      userStore.setUser(res.data)
      YkMessage({ message: '注册成功，欢迎加入！',  type: 'success'})
      router.push('/user')
    }else if(res && res.code === 400){
      // 用户名已被占用 / 参数不合法
      YkMessage({ message: res.message || '注册信息有误',  type: 'error'})
    }else{
      YkMessage({ message: res.message || '注册失败，请稍后重试',  type: 'error'})
    }
  }).catch(()=>{
    YkMessage({ message: '网络错误，请检查网络连接',  type: 'error'})
  })
}
</script>

<style lang="less" scoped>
@site-blue: #2B5AED;
@site-ink: #1E2025;
@site-sub: #6b707a;

.register-page {
  background: #f8f9fc;
  min-height: 100vh;
  display: flex;
  flex-direction: column;

  &__stage {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px 0;
  }

  &__footer {
    padding: 20px 0 30px;
    text-align: center;
    font-size: 15px;
    color: @site-sub;
  }
}

.register-card {
  width: 400px;
  min-height: 600px;
  background: #fff;
  border-radius: 20px;
  padding: 40px 40px 24px;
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
    margin-top: 12px;

    &:first-of-type { margin-top: 32px; }

    &::placeholder { color: @site-sub; }

    &:focus { box-shadow: 0 0 0 2px fade(@site-blue, 30%); }
  }

  &__btn {
    margin-top: 28px;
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

  &__agreement {
    margin-top: 58px;
    font-size: 14px;
    color: @site-sub;
  }
}
</style>
