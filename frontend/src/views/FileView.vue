<template>
  <div class="file-view">
    <TopTitle name="本地文件" :isSearch="false">
      <template #custom>
        <yk-space align="center">
          <yk-text type="third">图片、视频、音频大小不超过20M</yk-text>
          <UploadBox list-type="none" accept="image/*,video/*,audio/*" :multiple="true" @success="onUploaded" />
        </yk-space>
      </template>
    </TopTitle>

    <subsetVue :classify="2" @nowSubset="nowSelect" />
    <filesVue ref="filesRef" :subsetId="nowSubset" :pageSize="16" />
  </div>
</template>

<script lang="ts" setup>
import { ref } from "vue"
import TopTitle from '../components/bar/TopTitle.vue';
import filesVue from '../components/files/files.vue';
import subsetVue from '../components/subset/subset.vue';
import UploadBox from '../components/upload/UploadBox.vue';

const nowSubset = ref<number | string>(-1)

const filesRef = ref<InstanceType<typeof filesVue> | null>(null)

const nowSelect = (e: { id: number | string; type: string }) => {
  if (e.type === "all") {
    nowSubset.value = -1
  } else if (e.type === "subset" || e.type === "exclude") {
    nowSubset.value = e.id
  }
}

// 上传成功后刷新列表（不再整页 reload）
const onUploaded = () => {
  filesRef.value?.refresh?.()
}
</script>

<style lang="less" scoped>
.file-view {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: @space-xl;
}
</style>
