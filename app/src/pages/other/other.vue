<template>
  <view class="page">
    <view class="banner"><view class="banner-b"></view></view>
    <view class="profile-zone">
      <image v-if="user.avatar" class="avatar" :src="fileUrl(user.avatar)" mode="aspectFill" />
      <view v-else class="avatar placeholder">{{ (user.nickname || user.name || "墨")[0] }}</view>
      <view class="follow-btn" :class="{ active: following }" @click="toggleFollow">
        {{ following ? "已关注" : "+ 关注" }}
      </view>
      <view class="name">{{ user.nickname || user.name }}</view>
      <view class="bio">{{ user.bio || "这个人很懒，什么都没写" }}</view>

      <view class="stats">
        <view class="stat"><text class="num">{{ noteCount }}</text><text class="label">笔记</text></view>
        <view class="stat"><text class="num blue">{{ praiseTotal }}</text><text class="label">获赞</text></view>
        <view class="stat" @click="goFollows('following')"><text class="num">{{ followingCount }}</text><text class="label">关注</text></view>
        <view class="stat" @click="goFollows('follower')"><text class="num">{{ followerCount }}</text><text class="label">粉丝</text></view>
      </view>
    </view>

    <view class="section-title">TA 的笔记</view>
    <view class="grid">
      <view v-for="n in notes" :key="n.id" class="p-card" @click="goDetail(n.id)">
        <image v-if="n.cover" class="p-cover" :src="fileUrl(n.cover)" mode="aspectFill" />
        <view v-else class="p-cover empty" :class="'c' + (n.id % 4)"></view>
        <view class="p-title">{{ n.title }}</view>
        <view class="p-meta">
          <text class="p-time">{{ shortDate(n.moment) }}</text>
          <text class="p-like">♥ {{ n.praise_count ?? 0 }}</text>
        </view>
      </view>
    </view>
    <view v-if="notes.length === 0 && !loading" class="empty">TA 还没有公开笔记～</view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import { userProfileApi, followApi } from "@/api";
import { fileUrl } from "@/config";

const uid = ref(0);
const user = ref<any>({});
const following = ref(false);
const noteCount = ref(0);
const praiseTotal = ref(0);
const followingCount = ref(0);
const followerCount = ref(0);
const notes = ref<any[]>([]);
const loading = ref(false);

onLoad((opts: any) => {
  uid.value = Number(opts?.uid || 0);
  load();
});

function shortDate(t: string) {
  return t ? String(t).slice(5, 10) : "";
}

async function load() {
  loading.value = true;
  try {
    const p = await userProfileApi({ uid: uid.value });
    user.value = p.user || {};
    following.value = !!p.following;
    noteCount.value = p.note_count;
    praiseTotal.value = p.praise_total;
    followingCount.value = p.following_count;
    followerCount.value = p.follower_count;
    notes.value = p.notes || [];
    if (user.value.nickname) uni.setNavigationBarTitle({ title: user.value.nickname });
  } finally {
    loading.value = false;
  }
}

async function toggleFollow() {
  await followApi({ followingId: uid.value });
  following.value = !following.value;
  followerCount.value += following.value ? 1 : -1;
  uni.showToast({ title: following.value ? "已关注" : "已取消关注", icon: "none" });
}

function goDetail(id: number) {
  uni.navigateTo({ url: `/pages/detail/detail?id=${id}` });
}
function goFollows(type: string) {
  uni.navigateTo({ url: `/pages/follows/follows?type=${type}&uid=${uid.value}` });
}
</script>

<style scoped>
.page { min-height: 100vh; }
.banner {
  height: 220rpx;
  background: linear-gradient(135deg, #b8a9f5, #8fb8f5);
  position: relative;
  overflow: hidden;
}
.banner-b {
  position: absolute;
  right: -60rpx;
  top: 40rpx;
  width: 380rpx;
  height: 240rpx;
  background: rgba(255, 255, 255, 0.18);
  border-radius: 40rpx;
}
.profile-zone { padding: 0 32rpx; position: relative; }
.avatar {
  width: 140rpx;
  height: 140rpx;
  border-radius: 50%;
  border: 6rpx solid #fff;
  margin-top: -70rpx;
}
.avatar.placeholder {
  background: #fff;
  color: #2b5aed;
  font-size: 52rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}
.follow-btn {
  position: absolute;
  right: 32rpx;
  top: 24rpx;
  background: #2b5aed;
  color: #fff;
  border-radius: 999rpx;
  padding: 12rpx 36rpx;
  font-size: 24rpx;
  font-weight: 600;
}
.follow-btn.active {
  background: #eef0f5;
  color: #8a8f99;
}
.name { font-size: 36rpx; font-weight: 700; color: #1e2025; margin-top: 20rpx; }
.bio { font-size: 22rpx; color: #8a8f99; margin-top: 8rpx; }
.stats { display: flex; margin-top: 28rpx; }
.stat { display: flex; flex-direction: column; width: 140rpx; }
.num { font-size: 34rpx; font-weight: 700; color: #1e2025; }
.num.blue { color: #2b5aed; }
.label { font-size: 22rpx; color: #8a8f99; margin-top: 4rpx; }
.section-title {
  font-size: 28rpx;
  font-weight: 700;
  color: #1e2025;
  padding: 24rpx 32rpx 8rpx;
}
.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 20rpx;
  padding: 16rpx 24rpx 24rpx;
}
.p-card {
  width: calc(50% - 10rpx);
  background: #fff;
  border-radius: 20rpx;
  overflow: hidden;
}
.p-cover { width: 100%; height: 200rpx; }
.p-cover.empty.c0 { background: #ffe3df; }
.p-cover.empty.c1 { background: #dfe6ff; }
.p-cover.empty.c2 { background: #d6f4e8; }
.p-cover.empty.c3 { background: #fff0d6; }
.p-title {
  font-size: 24rpx;
  font-weight: 600;
  color: #1e2025;
  padding: 16rpx 20rpx 0;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.p-meta { display: flex; justify-content: space-between; padding: 12rpx 20rpx 18rpx; }
.p-time { font-size: 20rpx; color: #b5bac2; }
.p-like { font-size: 20rpx; color: #2b5aed; }
.empty { text-align: center; color: #8a8f99; font-size: 26rpx; padding: 80rpx 0; }
</style>
