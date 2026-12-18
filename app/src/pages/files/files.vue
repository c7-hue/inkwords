<template>
  <view class="page">
    <view class="add-row">
      <view class="add-btn" @click="upload">＋ 上传图片</view>
      <text class="count">共 {{ count }} 张</text>
    </view>

    <view v-if="list.length === 0 && !loading" class="empty">还没有上传过图片～</view>
    <view class="grid">
      <view v-for="f in list" :key="f.id" class="cell" @click="preview(f)" @longpress="del(f)">
        <image class="img" :src="fileUrl(f.url)" mode="aspectFill" :lazy-load="true" />
      </view>
    </view>
    <view class="tip">点击预览 · 长按删除（未被笔记引用的文件会一并清除）</view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { getFileApi, deleteFileApi } from "@/api";
import { baseUrl, fileUrl } from "@/config";
import { getToken } from "@/utils/request";

const list = ref<any[]>([]);
const count = ref(0);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    const d = await getFileApi({ pageSize: 100, nowPage: 1 });
    list.value = d.list || d.result || [];
    const c = d.count ?? d.total ?? list.value.length;
    count.value = c >= 0 ? c : list.value.length;
  } finally {
    loading.value = false;
  }
}

function upload() {
  uni.chooseImage({
    count: 9,
    success: async (res) => {
      uni.showLoading({ title: "上传中…" });
      let ok = 0;
      for (const path of res.tempFilePaths) {
        await new Promise<void>((resolve) => {
          uni.uploadFile({
            url: baseUrl + "/upload",
            filePath: path,
            name: "file",
            header: { Authorization: `Bearer ${getToken()}` },
            success: () => { ok++; resolve(); },
            fail: () => resolve(),
          });
        });
      }
      uni.hideLoading();
      uni.showToast({ title: `已上传 ${ok} 张`, icon: "none" });
      load();
    },
  });
}

function preview(f: any) {
  uni.previewImage({
    urls: list.value.map((x) => fileUrl(x.url)),
    current: fileUrl(f.url),
  });
}

function del(f: any) {
  uni.showModal({
    title: "删除图片",
    content: "确定删除这张图片吗？",
    success: async (m) => {
      if (m.confirm) {
        await deleteFileApi({ filesId: f.id });
        load();
      }
    },
  });
}

onShow(() => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  load();
});
</script>

<style scoped>
.page { padding: 24rpx; }
.add-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24rpx; }
.add-btn { background: #2b5aed; color: #fff; border-radius: 999rpx; padding: 14rpx 32rpx; font-size: 26rpx; font-weight: 600; }
.count { font-size: 22rpx; color: #8a8f99; }
.grid { display: flex; flex-wrap: wrap; gap: 12rpx; }
.cell { width: calc(33.33% - 8rpx); }
.img { width: 100%; height: 220rpx; border-radius: 12rpx; }
.empty { text-align: center; color: #8a8f99; font-size: 26rpx; padding: 120rpx 0; }
.tip { text-align: center; color: #b5bac2; font-size: 20rpx; padding: 24rpx 0; }
</style>
