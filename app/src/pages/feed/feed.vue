<template>
  <view class="page">
    <!-- 顶部：logo + 搜索 -->
    <view class="header">
      <text class="logo">墨语</text>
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
      <view class="search-box">
        <text class="search-icon">🔍</text>
        <input
          class="search-input"
          v-model="searchTerm"
          placeholder="搜索"
          confirm-type="search"
          @confirm="reload"
        />
      </view>
    </view>

    <!-- 双列瀑布流 -->
    <view class="waterfall">
      <view class="col" v-for="(col, ci) in columns" :key="ci">
        <view v-for="item in col" :key="item.id" class="card" @click="goDetail(item.id)">
          <image
            v-if="item.cover"
            class="cover"
            :src="fileUrl(item.cover)"
            mode="widthFix"
            :lazy-load="true"
          />
          <view v-else class="cover empty" :class="'c' + (item.id % 4)"></view>
          <view class="card-body">
            <view class="title">{{ item.title }}</view>
            <view class="meta">
              <image
                v-if="item.avatar"
                class="avatar"
                :src="fileUrl(item.avatar)"
                mode="aspectFill"
              />
              <view v-else class="avatar placeholder">{{ (item.nickname || "墨")[0] }}</view>
              <text class="nick">{{ item.nickname || "匿名" }}</text>
              <text class="like">♥</text>
              <text class="count">{{ item.praise_count }}</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <view v-if="list.length === 0 && !loading" class="empty">
      {{ tab === "follow" ? "你关注的人还没发笔记，去推荐页逛逛吧～" : "这里还空空如也～" }}
    </view>
    <view v-else class="loading" @click="loadMore">{{ loadingText }}</view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import { onShow, onReachBottom, onPullDownRefresh } from "@dcloudio/uni-app";
import { feedApi, type FeedItem } from "@/api";
import { fileUrl } from "@/config";

const tabs = [
  { key: "recommend", label: "推荐" },
  { key: "follow", label: "关注" },
];
const tab = ref("recommend");
const searchTerm = ref("");
const list = ref<FeedItem[]>([]);
const total = ref(0);
const nowPage = ref(1);
const pageSize = 10;
const loading = ref(false);
const loadingText = ref("上拉加载更多");
const needRefresh = ref(false);

// 双列瀑布：按原始顺序左右交替，封面用 widthFix 自适应高度，自然形成错落
const columns = computed(() => {
  const cols: FeedItem[][] = [[], []];
  list.value.forEach((item, i) => cols[i % 2].push(item));
  return cols;
});

async function fetchList(reset = false) {
  if (loading.value) return;
  loading.value = true;
  if (reset) nowPage.value = 1;
  try {
    const data = await feedApi({
      tab: tab.value,
      pageSize,
      nowPage: nowPage.value,
      searchTerm: searchTerm.value.trim() || undefined,
    });
    list.value = reset ? data.list : list.value.concat(data.list);
    total.value = data.total;
    loadingText.value = list.value.length >= total.value ? "— 没有更多了 —" : "上拉加载更多";
  } catch {
    loadingText.value = "加载失败，点我重试";
  } finally {
    loading.value = false;
    uni.stopPullDownRefresh();
  }
}

function reload() {
  fetchList(true);
}
function loadMore() {
  if (loading.value) return;
  if (list.value.length > 0 && list.value.length >= total.value) return;
  nowPage.value += 1;
  fetchList();
}
function switchTab(key: string) {
  if (tab.value === key) return;
  tab.value = key;
  reload();
}
function goDetail(id: number) {
  // 从详情/发布页返回时刷新列表（点赞数等可能变了）
  needRefresh.value = true;
  uni.navigateTo({ url: `/pages/detail/detail?id=${id}` });
}

onShow(() => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  if (list.value.length === 0 || needRefresh.value) {
    needRefresh.value = false;
    fetchList(true);
  }
});
onReachBottom(() => loadMore());
onPullDownRefresh(() => fetchList(true));
</script>

<style scoped>
.page {
  padding: 0 24rpx 24rpx;
}
.header {
  display: flex;
  align-items: center;
  padding: 20rpx 0 16rpx;
}
.logo {
  font-size: 38rpx;
  font-weight: 700;
  color: #1e2025;
  margin-right: 40rpx;
}
.tabs {
  display: flex;
  gap: 36rpx;
  flex: 1;
}
.tab {
  font-size: 30rpx;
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
  width: 32rpx;
  height: 6rpx;
  border-radius: 6rpx;
  background: #2b5aed;
}
.search-box {
  display: flex;
  align-items: center;
  background: #fff;
  border-radius: 999rpx;
  height: 64rpx;
  padding: 0 20rpx;
  width: 180rpx;
}
.search-icon {
  font-size: 24rpx;
  margin-right: 8rpx;
}
.search-input {
  flex: 1;
  font-size: 24rpx;
}
.waterfall {
  display: flex;
  gap: 20rpx;
  align-items: flex-start;
}
.col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  min-width: 0;
}
.card {
  background: #fff;
  border-radius: 20rpx;
  overflow: hidden;
  box-shadow: 0 4rpx 16rpx rgba(30, 32, 37, 0.04);
}
.cover {
  width: 100%;
  display: block;
}
.cover.empty {
  height: 220rpx;
}
.cover.empty.c0 {
  background: #ffe3df;
}
.cover.empty.c1 {
  background: #dfe6ff;
}
.cover.empty.c2 {
  background: #d6f4e8;
}
.cover.empty.c3 {
  background: #fff0d6;
}
.card-body {
  padding: 18rpx 20rpx 20rpx;
}
.title {
  font-size: 26rpx;
  font-weight: 600;
  line-height: 1.4;
  color: #1e2025;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.meta {
  display: flex;
  align-items: center;
  margin-top: 16rpx;
}
.avatar {
  width: 36rpx;
  height: 36rpx;
  border-radius: 50%;
}
.avatar.placeholder {
  background: #b6c2f5;
  color: #fff;
  font-size: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.nick {
  font-size: 20rpx;
  color: #8a8f99;
  margin-left: 10rpx;
  flex: 1;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.like {
  color: #2b5aed;
  font-size: 22rpx;
}
.count {
  font-size: 20rpx;
  color: #8a8f99;
  margin-left: 6rpx;
}
.loading {
  text-align: center;
  color: #8a8f99;
  font-size: 24rpx;
  padding: 24rpx 0 40rpx;
}
.empty {
  text-align: center;
  color: #8a8f99;
  font-size: 26rpx;
  padding: 120rpx 0;
}
</style>
