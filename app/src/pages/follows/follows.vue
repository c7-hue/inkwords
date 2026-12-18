<template>
  <view class="page">
    <view class="tabs">
      <view
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: type === t.key }"
        @click="switchTab(t.key)"
      >
        {{ t.label }}
      </view>
    </view>

    <view v-if="list.length === 0 && !loading" class="empty">
      {{ type === "following" ? "还没有关注任何人～" : "还没有粉丝～" }}
    </view>
    <view v-for="u in list" :key="u.id" class="row" @click="goOther(u)">
      <image v-if="u.avatar" class="avatar" :src="fileUrl(u.avatar)" mode="aspectFill" />
      <view v-else class="avatar placeholder">{{ (u.nickname || "墨")[0] }}</view>
      <view class="main">
        <view class="name">{{ u.nickname || u.name }}</view>
        <view class="bio">{{ u.bio || "" }}</view>
      </view>
      <view
        v-if="!u.is_self"
        class="follow-btn"
        :class="{ active: u.following }"
        @click.stop="toggleFollow(u)"
      >
        {{ u.following ? "已关注" : "+ 关注" }}
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import { followListApi, followApi } from "@/api";
import { fileUrl } from "@/config";

const tabs = [
  { key: "following", label: "关注" },
  { key: "follower", label: "粉丝" },
];
const type = ref("following");
const uid = ref<number | undefined>(undefined);
const list = ref<any[]>([]);
const loading = ref(false);

onLoad((opts: any) => {
  type.value = opts?.type === "follower" ? "follower" : "following";
  const u = Number(opts?.uid || 0);
  uid.value = u > 0 ? u : undefined;
  uni.setNavigationBarTitle({ title: type.value === "follower" ? "粉丝" : "关注" });
  load();
});

async function load() {
  loading.value = true;
  try {
    const d = await followListApi({ uid: uid.value, type: type.value, pageSize: 100, nowPage: 1 });
    list.value = d.list || [];
  } finally {
    loading.value = false;
  }
}

function switchTab(key: string) {
  if (type.value === key) return;
  type.value = key;
  load();
}

async function toggleFollow(u: any) {
  await followApi({ followingId: u.id });
  u.following = !u.following;
}

function goOther(u: any) {
  uni.navigateTo({ url: `/pages/other/other?uid=${u.id}` });
}
</script>

<style scoped>
.page { padding: 16rpx 24rpx; }
.tabs { display: flex; gap: 32rpx; padding: 8rpx 0 20rpx; }
.tab { font-size: 26rpx; color: #8a8f99; padding: 8rpx 24rpx; border-radius: 999rpx; background: #fff; }
.tab.active { color: #fff; font-weight: 600; background: #2b5aed; }
.row { background: #fff; border-radius: 20rpx; padding: 24rpx; display: flex; align-items: center; margin-bottom: 16rpx; }
.avatar { width: 80rpx; height: 80rpx; border-radius: 50%; }
.avatar.placeholder { background: #b6c2f5; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 32rpx; }
.main { flex: 1; margin-left: 20rpx; min-width: 0; }
.name { font-size: 28rpx; font-weight: 600; color: #1e2025; }
.bio { font-size: 20rpx; color: #8a8f99; margin-top: 6rpx; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.follow-btn { padding: 10rpx 28rpx; border-radius: 999rpx; background: #2b5aed; color: #fff; font-size: 22rpx; }
.follow-btn.active { background: #eef0f5; color: #8a8f99; }
.empty { text-align: center; color: #8a8f99; font-size: 26rpx; padding: 120rpx 0; }
</style>
