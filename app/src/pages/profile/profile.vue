<template>
  <view class="page">
    <!-- banner + 资料 -->
    <view class="banner">
      <view class="banner-b"></view>
    </view>
    <view class="profile-zone">
      <image v-if="user.avatar" class="avatar" :src="fileUrl(user.avatar)" mode="aspectFill" />
      <view v-else class="avatar placeholder">{{ (user.nickname || user.name || "墨")[0] }}</view>
      <view class="edit-btn" @click="goEdit">编辑资料</view>
      <view class="name">{{ user.nickname || user.name || "未登录" }}</view>
      <view class="bio">{{ user.bio || "这个人很懒，什么都没写" }}</view>

      <!-- 数据 -->
      <view class="stats">
        <view class="stat" @click="goNotes">
          <text class="num">{{ noteCount }}</text>
          <text class="label">笔记</text>
        </view>
        <view class="stat">
          <text class="num blue">{{ praiseTotal }}</text>
          <text class="label">获赞</text>
        </view>
        <view class="stat" @click="goFollows('following')">
          <text class="num">{{ followingCount }}</text>
          <text class="label">关注</text>
        </view>
        <view class="stat" @click="goFollows('follower')">
          <text class="num">{{ followerCount }}</text>
          <text class="label">粉丝</text>
        </view>
      </view>
    </view>

    <!-- 页签 -->
    <view class="tabs">
      <view
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: tab === t.key }"
        @click="switchTab(t.key)"
      >
        {{ t.label }}
        <view v-if="tab === t.key" class="tab-line"></view>
      </view>
    </view>

    <!-- 合集横条（仅笔记 tab 且有合集时） -->
    <scroll-view v-if="tab === 'notes' && albums.length > 0" scroll-x class="albums">
      <view v-for="a in albums" :key="a.id" class="album" @click="goAlbum">
        <image v-if="a.covers && a.covers[0]" class="album-cover" :src="fileUrl(a.covers[0])" mode="aspectFill" />
        <view v-else class="album-cover"></view>
        <view class="album-info">
          <view class="album-name">{{ a.name }}</view>
          <view class="album-count">{{ a.latest ? shortDate(a.latest) + " 更新" : "暂无笔记" }}</view>
        </view>
      </view>
    </scroll-view>

    <!-- 笔记网格 -->
    <view class="grid">
      <view v-for="n in notes" :key="n.id" class="p-card" @click="goDetail(n.id)">
        <image v-if="n.cover" class="p-cover" :src="fileUrl(n.cover)" mode="aspectFill" />
        <view v-else class="p-cover empty" :class="'c' + (n.id % 4)"></view>
        <view v-if="n.is_top || n.top" class="top-badge">置顶</view>
        <view class="p-title">{{ n.title }}</view>
        <view class="p-meta">
          <text class="p-time">{{ shortDate(n.moment) }}</text>
          <text class="p-like">♥ {{ n.praise_count ?? n.praise ?? 0 }}</text>
        </view>
      </view>
    </view>
    <view v-if="notes.length === 0 && !loading" class="empty">这里还没有内容～</view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { getUserInfoApi, userProfileApi, userProfileTabApi, subsetApi } from "@/api";
import { fileUrl } from "@/config";

const user = ref<any>({});
const uid = ref(0);
const noteCount = ref(0);
const praiseTotal = ref(0);
const followingCount = ref(0);
const followerCount = ref(0);
const albums = ref<any[]>([]);
const tabs = [
  { key: "notes", label: "笔记" },
  { key: "fav", label: "收藏" },
  { key: "praised", label: "赞过" },
  { key: "private", label: "私密" },
];
const tab = ref("notes");
const notes = ref<any[]>([]);
const loading = ref(false);

function shortDate(t: string) {
  return t ? String(t).slice(5, 10) : "";
}

async function loadProfile() {
  const me = await getUserInfoApi({});
  user.value = me;
  uid.value = me.id;
  const p = await userProfileApi({ uid: me.id });
  noteCount.value = p.note_count;
  praiseTotal.value = p.praise_total;
  followingCount.value = p.following_count;
  followerCount.value = p.follower_count;
  try {
    const s = await subsetApi({ classify: 0 });
    albums.value = (Array.isArray(s) ? s : s.list || []).filter((x: any) => (x.count || 0) > 0 || true);
  } catch { /* 合集为空 */ }
}

async function loadTab() {
  loading.value = true;
  try {
    const d = await userProfileTabApi({ uid: uid.value, tab: tab.value, pageSize: 50, nowPage: 1 });
    notes.value = d.list || [];
  } finally {
    loading.value = false;
  }
}

function switchTab(key: string) {
  if (tab.value === key) return;
  tab.value = key;
  loadTab();
}

function goDetail(id: number) {
  uni.navigateTo({ url: `/pages/detail/detail?id=${id}` });
}
function goEdit() {
  uni.navigateTo({ url: "/pages/edit-profile/edit-profile" });
}
function goNotes() {
  uni.navigateTo({ url: "/pages/notes/notes" });
}
function goAlbum() {
  uni.navigateTo({ url: "/pages/album/album" });
}
function goFollows(type: string) {
  uni.navigateTo({ url: `/pages/follows/follows?type=${type}&uid=${uid.value}` });
}

onShow(async () => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  try {
    await loadProfile();
    await loadTab();
  } catch { /* request.ts 已提示 */ }
});
</script>

<style scoped>
.page {
  min-height: 100vh;
}
.banner {
  height: 260rpx;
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
.profile-zone {
  padding: 0 32rpx;
  position: relative;
}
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
.edit-btn {
  position: absolute;
  right: 32rpx;
  top: 24rpx;
  background: #fff;
  border: 1rpx solid #eef0f4;
  border-radius: 999rpx;
  padding: 12rpx 32rpx;
  font-size: 24rpx;
  color: #1e2025;
}
.name {
  font-size: 36rpx;
  font-weight: 700;
  color: #1e2025;
  margin-top: 20rpx;
}
.bio {
  font-size: 22rpx;
  color: #8a8f99;
  margin-top: 8rpx;
}
.stats {
  display: flex;
  margin-top: 28rpx;
}
.stat {
  display: flex;
  flex-direction: column;
  width: 140rpx;
}
.num {
  font-size: 34rpx;
  font-weight: 700;
  color: #1e2025;
}
.num.blue {
  color: #2b5aed;
}
.label {
  font-size: 22rpx;
  color: #8a8f99;
  margin-top: 4rpx;
}
.tabs {
  display: flex;
  gap: 44rpx;
  padding: 28rpx 32rpx 16rpx;
}
.tab {
  font-size: 28rpx;
  color: #8a8f99;
  position: relative;
  padding-bottom: 8rpx;
}
.tab.active {
  color: #1e2025;
  font-weight: 700;
}
.tab-line {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  bottom: 0;
  width: 28rpx;
  height: 6rpx;
  border-radius: 6rpx;
  background: #2b5aed;
}
.albums {
  white-space: nowrap;
  padding: 0 24rpx 8rpx;
}
.album {
  display: inline-flex;
  align-items: center;
  background: #fff;
  border: 1rpx solid #eef0f4;
  border-radius: 16rpx;
  padding: 16rpx;
  margin-right: 16rpx;
  width: 216rpx;
}
.album-cover {
  width: 64rpx;
  height: 64rpx;
  border-radius: 12rpx;
  background: #dfe6ff;
  flex-shrink: 0;
}
.album-info {
  margin-left: 14rpx;
  min-width: 0;
}
.album-name {
  font-size: 20rpx;
  font-weight: 600;
  color: #1e2025;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.album-count {
  font-size: 18rpx;
  color: #8a8f99;
  margin-top: 4rpx;
}
.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 20rpx;
  padding: 24rpx;
}
.p-card {
  width: calc(50% - 10rpx);
  background: #fff;
  border-radius: 20rpx;
  overflow: hidden;
  position: relative;
}
.p-cover {
  width: 100%;
  height: 200rpx;
}
.p-cover.empty.c0 { background: #ffe3df; }
.p-cover.empty.c1 { background: #dfe6ff; }
.p-cover.empty.c2 { background: #d6f4e8; }
.p-cover.empty.c3 { background: #fff0d6; }
.top-badge {
  position: absolute;
  left: 16rpx;
  top: 16rpx;
  background: #2b5aed;
  color: #fff;
  font-size: 18rpx;
  padding: 4rpx 16rpx;
  border-radius: 999rpx;
}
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
.p-meta {
  display: flex;
  justify-content: space-between;
  padding: 12rpx 20rpx 18rpx;
}
.p-time {
  font-size: 20rpx;
  color: #b5bac2;
}
.p-like {
  font-size: 20rpx;
  color: #2b5aed;
}
.empty {
  text-align: center;
  color: #8a8f99;
  font-size: 26rpx;
  padding: 80rpx 0;
}
</style>
