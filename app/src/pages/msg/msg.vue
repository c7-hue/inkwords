<template>
  <view class="page">
    <!-- 头部 -->
    <view class="header">
      <text class="title">消息</text>
      <text v-if="tab !== 'dm'" class="read-all" @click="readAll">✓ 全部已读</text>
    </view>

    <!-- 页签：全部/评论/点赞/私信 -->
    <view class="tabs">
      <view
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: tab === t.key }"
        @click="switchTab(t.key)"
      >
        {{ t.label }}
        <view v-if="t.key === 'dm' && dmUnread > 0" class="dm-badge">{{ dmUnread }}</view>
        <view v-if="tab === t.key" class="tab-line"></view>
      </view>
    </view>

    <!-- 通知列表 -->
    <template v-if="tab !== 'dm'">
      <view v-if="notices.length === 0 && !loading" class="empty">暂无消息</view>
      <view
        v-for="n in notices"
        :key="n.id"
        class="msg-row"
        @click="openNotice(n)"
      >
        <view v-if="!n.is_read" class="unread-dot"></view>
        <image
          v-if="n.actor_avatar"
          class="msg-av"
          :src="fileUrl(n.actor_avatar)"
          mode="aspectFill"
        />
        <view v-else class="msg-av placeholder">{{ (n.actor_nickname || "墨")[0] }}</view>
        <view class="msg-main">
          <view class="msg-title">
            {{ n.actor_nickname || "有人" }} {{ typeText(n)
            }}<text v-if="n.cnt > 1" class="msg-cnt"> 等 {{ n.cnt }} 人</text>
          </view>
          <view v-if="n.content" class="msg-quote">"{{ n.content }}"</view>
          <view v-if="n.article_title" class="msg-quote">《{{ n.article_title }}》</view>
        </view>
        <view class="msg-side">
          <text class="msg-time">{{ shortTime(n.moment) }}</text>
          <image
            v-if="n.article_cover"
            class="msg-thumb"
            :src="fileUrl(n.article_cover)"
            mode="aspectFill"
          />
        </view>
      </view>
      <view v-if="notices.length > 0" class="loading" @click="loadMore">{{ loadingText }}</view>
    </template>

    <!-- 私信会话列表 -->
    <template v-else>
      <view v-if="convs.length === 0 && !loading" class="empty">暂无私信</view>
      <view v-for="c in convs" :key="c.uid" class="msg-row" @click="goChat(c)">
        <image
          v-if="c.avatar"
          class="msg-av"
          :src="fileUrl(c.avatar)"
          mode="aspectFill"
        />
        <view v-else class="msg-av placeholder">{{ (c.nickname || "墨")[0] }}</view>
        <view class="msg-main">
          <view class="msg-title">{{ c.nickname || "用户 " + c.uid }}</view>
          <view class="msg-quote one-line">{{ c.last && c.last.content }}</view>
        </view>
        <view class="msg-side">
          <text class="msg-time">{{ shortTime(c.moment) }}</text>
          <view v-if="c.unread > 0" class="dm-badge row-badge">{{ c.unread }}</view>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import {
  noticeListApi, noticeReadApi, noticeReadAllApi,
  dmConversationsApi, dmUnreadApi,
} from "@/api";
import { fileUrl } from "@/config";

const tabs = [
  { key: "", label: "全部" },
  { key: "comment", label: "评论" },
  { key: "praise", label: "点赞" },
  { key: "dm", label: "私信" },
];
const tab = ref("");
const notices = ref<any[]>([]);
const convs = ref<any[]>([]);
const dmUnread = ref(0);
const total = ref(0);
const nowPage = ref(1);
const pageSize = 20;
const loading = ref(false);
const loadingText = ref("上拉加载更多");

function shortTime(t: string) {
  if (!t) return "";
  const m = String(t).slice(5, 16);
  const today = new Date();
  const pad = (n: number) => (n < 10 ? "0" + n : "" + n);
  const todayStr = `${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  if (m.startsWith(todayStr)) return m.slice(6, 11);
  return m.slice(0, 5);
}

// 通知动作文案（后端 content 只有评论类有值，动作由 type 决定）
function typeText(n: any): string {
  switch (n.type) {
    case "praise":
      return "赞了你的笔记";
    case "collect":
      return "收藏了你的笔记";
    case "comment":
      return "评论了你的笔记";
    case "reply":
      return "回复了你的评论";
    default:
      return n.content || "与你互动";
  }
}

async function loadNotices(reset = false) {
  if (loading.value) return;
  loading.value = true;
  if (reset) nowPage.value = 1;
  try {
    const d = await noticeListApi({ tab: tab.value, pageSize, nowPage: nowPage.value });
    notices.value = reset ? d.list : notices.value.concat(d.list);
    total.value = d.total;
    loadingText.value = notices.value.length >= total.value ? "— 没有更多了 —" : "上拉加载更多";
  } finally {
    loading.value = false;
  }
}

async function loadConvs() {
  loading.value = true;
  try {
    const d: any = await dmConversationsApi({});
    const arr = Array.isArray(d) ? d : d.list || Object.values(d);
    convs.value = (arr as any[]).sort((a, b) => String(b.moment).localeCompare(String(a.moment)));
  } finally {
    loading.value = false;
  }
}

async function loadDmUnread() {
  try {
    const d: any = await dmUnreadApi({});
    dmUnread.value = d.count ?? d.unread ?? 0;
  } catch { /* 忽略 */ }
}

function switchTab(key: string) {
  if (tab.value === key) return;
  tab.value = key;
  if (key === "dm") loadConvs();
  else loadNotices(true);
}

async function openNotice(n: any) {
  if (!n.is_read) {
    n.is_read = 1;
    noticeReadApi({ id: n.id }).catch(() => {});
  }
  if (n.article_id) {
    uni.navigateTo({ url: `/pages/detail/detail?id=${n.article_id}` });
  }
}

function goChat(c: any) {
  uni.navigateTo({
    url: `/pages/dm/dm?uid=${c.uid}&name=${encodeURIComponent(c.nickname || "私信")}&avatar=${encodeURIComponent(c.avatar || "")}`,
  });
}

async function readAll() {
  await noticeReadAllApi({ tab: tab.value });
  loadNotices(true);
  uni.showToast({ title: "已全部已读", icon: "none" });
}

function loadMore() {
  if (notices.value.length >= total.value) return;
  nowPage.value += 1;
  loadNotices();
}

onShow(() => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  loadDmUnread();
  if (tab.value === "dm") loadConvs();
  else loadNotices(true);
});
</script>

<style scoped>
.page {
  padding: 24rpx 0;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 24rpx;
  margin-bottom: 20rpx;
}
.title {
  font-size: 40rpx;
  font-weight: 700;
  color: #1e2025;
}
.read-all {
  font-size: 22rpx;
  color: #8a8f99;
}
.tabs {
  display: flex;
  gap: 40rpx;
  padding: 0 24rpx 16rpx;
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
.dm-badge {
  position: absolute;
  top: -8rpx;
  right: -28rpx;
  min-width: 28rpx;
  height: 28rpx;
  border-radius: 14rpx;
  background: #f43f5e;
  color: #fff;
  font-size: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6rpx;
}
.row-badge {
  position: static;
  margin-top: 8rpx;
}
.msg-row {
  background: #fff;
  padding: 24rpx 24rpx;
  display: flex;
  align-items: flex-start;
  position: relative;
  border-bottom: 1rpx solid #f5f7fa;
}
.unread-dot {
  position: absolute;
  left: 10rpx;
  top: 50%;
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: #2b5aed;
}
.msg-av {
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  flex-shrink: 0;
}
.msg-av.placeholder {
  background: #b6c2f5;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
}
.msg-main {
  flex: 1;
  margin-left: 20rpx;
  min-width: 0;
}
.msg-title {
  font-size: 26rpx;
  font-weight: 600;
  color: #1e2025;
  line-height: 1.4;
}
.msg-cnt {
  font-weight: 400;
  color: #8a8f99;
}
.msg-quote {
  font-size: 22rpx;
  color: #8a8f99;
  margin-top: 8rpx;
}
.one-line {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.msg-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-left: 12rpx;
}
.msg-time {
  font-size: 20rpx;
  color: #b5bac2;
  white-space: nowrap;
}
.msg-thumb {
  width: 72rpx;
  height: 72rpx;
  border-radius: 12rpx;
  margin-top: 10rpx;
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
  padding: 140rpx 0;
}
</style>
