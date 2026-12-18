<template>
  <view class="page">
    <!-- 头像 -->
    <view class="avatar-row" @click="changeAvatar">
      <image v-if="form.avatar" class="avatar" :src="fileUrl(form.avatar)" mode="aspectFill" />
      <view v-else class="avatar placeholder">{{ (form.nickname || form.name || "墨")[0] }}</view>
      <text class="avatar-tip">点击更换头像</text>
    </view>

    <!-- 资料 -->
    <view class="card">
      <view class="field">
        <text class="label">用户名</text>
        <text class="value gray">{{ form.name }}</text>
      </view>
      <view class="field">
        <text class="label">昵称</text>
        <input class="input" v-model="form.nickname" maxlength="20" placeholder="给自己起个昵称" />
      </view>
      <view class="field">
        <text class="label">邮箱</text>
        <input class="input" v-model="form.email" placeholder="选填" />
      </view>
      <view class="field column">
        <text class="label">简介</text>
        <textarea class="textarea" v-model="form.bio" maxlength="100" placeholder="介绍一下自己吧" />
      </view>
      <button class="btn primary" :disabled="saving" @click="saveInfo">保存资料</button>
    </view>

    <!-- 修改密码 -->
    <view class="card">
      <view class="card-title">修改密码</view>
      <view class="field">
        <text class="label">原密码</text>
        <input class="input" v-model="psw.oldPsw" password placeholder="输入原密码" />
      </view>
      <view class="field">
        <text class="label">新密码</text>
        <input class="input" v-model="psw.newPsw" password placeholder="至少 6 位" />
      </view>
      <button class="btn plain" :disabled="saving" @click="savePsw">确认修改</button>
    </view>

    <!-- 退出 -->
    <button class="logout" @click="logout">退出登录</button>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { getUserInfoApi, updateUserInfoApi, changePasswordApi } from "@/api";
import { baseUrl, fileUrl } from "@/config";
import { getToken, clearAuth } from "@/utils/request";

const form = ref<any>({ name: "", nickname: "", email: "", bio: "", avatar: "" });
const psw = ref({ oldPsw: "", newPsw: "" });
const saving = ref(false);

onShow(async () => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  try {
    const me = await getUserInfoApi({});
    form.value = {
      name: me.name || "",
      nickname: me.nickname || "",
      email: me.email || "",
      bio: me.bio || "",
      avatar: me.avatar || "",
    };
  } catch { /* 已提示 */ }
});

function changeAvatar() {
  uni.chooseImage({
    count: 1,
    success: (res) => {
      uni.showLoading({ title: "上传中…" });
      uni.uploadFile({
        url: baseUrl + "/upload",
        filePath: res.tempFilePaths[0],
        name: "file",
        header: { Authorization: `Bearer ${getToken()}` },
        success: async (up) => {
          try {
            const body = JSON.parse(up.data);
            if (body.code === 200 && body.data) {
              const filename = body.data.url || body.data.filename || "";
              await updateUserInfoApi({ avatar: filename });
              form.value.avatar = filename;
              uni.showToast({ title: "头像已更新", icon: "success" });
            } else {
              uni.showToast({ title: body.message || "上传失败", icon: "none" });
            }
          } catch {
            uni.showToast({ title: "上传失败", icon: "none" });
          }
        },
        fail: () => uni.showToast({ title: "上传失败", icon: "none" }),
        complete: () => uni.hideLoading(),
      });
    },
  });
}

async function saveInfo() {
  saving.value = true;
  try {
    await updateUserInfoApi({
      nickname: form.value.nickname.trim(),
      email: form.value.email.trim(),
      bio: form.value.bio.trim(),
    });
    uni.showToast({ title: "已保存", icon: "success" });
  } catch { /* 已提示 */ } finally {
    saving.value = false;
  }
}

async function savePsw() {
  if (!psw.value.oldPsw || psw.value.newPsw.length < 6) {
    uni.showToast({ title: "原密码必填，新密码至少 6 位", icon: "none" });
    return;
  }
  saving.value = true;
  try {
    await changePasswordApi({ oldPsw: psw.value.oldPsw, newPsw: psw.value.newPsw });
    uni.showToast({ title: "密码已修改", icon: "success" });
    psw.value = { oldPsw: "", newPsw: "" };
  } catch { /* 已提示 */ } finally {
    saving.value = false;
  }
}

function logout() {
  uni.showModal({
    title: "提示",
    content: "确定退出登录吗？",
    success: (r) => {
      if (r.confirm) {
        clearAuth();
        uni.reLaunch({ url: "/pages/login/login" });
      }
    },
  });
}
</script>

<style scoped>
.page { padding: 24rpx; }
.avatar-row {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 24rpx 0 32rpx;
}
.avatar { width: 140rpx; height: 140rpx; border-radius: 50%; }
.avatar.placeholder {
  background: #2b5aed;
  color: #fff;
  font-size: 52rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}
.avatar-tip { font-size: 20rpx; color: #8a8f99; margin-top: 12rpx; }
.card { background: #fff; border-radius: 20rpx; padding: 28rpx; margin-bottom: 24rpx; }
.card-title { font-size: 28rpx; font-weight: 700; color: #1e2025; margin-bottom: 20rpx; }
.field { display: flex; align-items: center; padding: 18rpx 0; border-bottom: 1rpx solid #f5f7fa; }
.field.column { flex-direction: column; align-items: flex-start; }
.label { width: 120rpx; font-size: 26rpx; color: #8a8f99; }
.value.gray { color: #b5bac2; font-size: 26rpx; }
.input { flex: 1; font-size: 26rpx; color: #1e2025; }
.textarea {
  width: 100%;
  height: 120rpx;
  margin-top: 12rpx;
  background: #f5f7fa;
  border-radius: 12rpx;
  padding: 16rpx;
  font-size: 26rpx;
  box-sizing: border-box;
}
.btn { margin-top: 28rpx; height: 80rpx; line-height: 80rpx; border-radius: 999rpx; font-size: 28rpx; }
.btn.primary { background: #2b5aed; color: #fff; }
.btn.plain { background: #eaefff; color: #2b5aed; }
.logout { background: #fff; color: #f43f5e; border-radius: 20rpx; font-size: 28rpx; height: 88rpx; line-height: 88rpx; }
</style>
