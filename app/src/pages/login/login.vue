<template>
  <view class="page">
    <view class="logo">墨语</view>
    <view class="slogan">AI 助力的图文创作与分享社区</view>

    <view class="form">
      <input class="input" v-model="form.name" placeholder="用户名" maxlength="30" />
      <input
        v-if="isRegister"
        class="input"
        v-model="form.nickname"
        placeholder="昵称（选填，默认同用户名）"
        maxlength="20"
      />
      <input class="input" v-model="form.password" password placeholder="密码（至少 6 位）" maxlength="50" />
      <input
        v-if="isRegister"
        class="input"
        v-model="form.confirm"
        password
        placeholder="确认密码"
        maxlength="50"
      />

      <button class="btn" :disabled="loading" @click="submit">
        {{ loading ? "请稍候…" : isRegister ? "注册并登录" : "登录" }}
      </button>

      <view class="switch" @click="isRegister = !isRegister">
        {{ isRegister ? "已有账号？去登录" : "没有账号？去注册" }}
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import { loginApi, registerApi } from "@/api";
import { setToken } from "@/utils/request";

const isRegister = ref(false);
const loading = ref(false);
const form = reactive({ name: "", nickname: "", password: "", confirm: "" });

onLoad(() => {
  // 已登录直接进首页
  if (uni.getStorageSync("token")) {
    uni.switchTab({ url: "/pages/feed/feed" });
  }
});

async function submit() {
  const name = form.name.trim();
  if (!name || !form.password) {
    uni.showToast({ title: "请输入用户名和密码", icon: "none" });
    return;
  }
  if (isRegister.value) {
    if (form.password.length < 6) {
      uni.showToast({ title: "密码至少 6 位", icon: "none" });
      return;
    }
    if (form.password !== form.confirm) {
      uni.showToast({ title: "两次输入的密码不一致", icon: "none" });
      return;
    }
  }
  loading.value = true;
  try {
    const res = isRegister.value
      ? await registerApi({
          name,
          password: form.password,
          nickname: form.nickname.trim() || name,
        })
      : await loginApi({ name, psw: form.password });
    setToken(res.token);
    uni.setStorageSync("user", {
      id: res.id,
      name: res.name,
      nickname: res.nickname,
      avatar: res.avatar,
      role: res.role,
    });
    uni.showToast({ title: isRegister.value ? "注册成功" : "欢迎回来", icon: "success" });
    setTimeout(() => uni.switchTab({ url: "/pages/feed/feed" }), 500);
  } catch {
    // request.ts 里已统一 toast 提示
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: linear-gradient(180deg, #eef2ff 0%, #f6f7f9 40%);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 160rpx 48rpx 0;
  box-sizing: border-box;
}
.logo {
  font-size: 72rpx;
  font-weight: 700;
  color: #3b63f3;
  letter-spacing: 8rpx;
}
.slogan {
  margin-top: 16rpx;
  color: #8a8f99;
  font-size: 26rpx;
}
.form {
  width: 100%;
  margin-top: 80rpx;
  background: #fff;
  border-radius: 24rpx;
  padding: 48rpx 32rpx;
  box-shadow: 0 8rpx 32rpx rgba(59, 99, 243, 0.08);
  box-sizing: border-box;
}
.input {
  height: 88rpx;
  background: #f6f7f9;
  border-radius: 16rpx;
  padding: 0 28rpx;
  margin-bottom: 24rpx;
  font-size: 28rpx;
}
.btn {
  height: 88rpx;
  line-height: 88rpx;
  background: #3b63f3;
  color: #fff;
  border-radius: 16rpx;
  font-size: 30rpx;
  margin-top: 8rpx;
}
.btn[disabled] {
  opacity: 0.6;
}
.switch {
  text-align: center;
  color: #3b63f3;
  font-size: 26rpx;
  margin-top: 28rpx;
}
</style>
