<template>
  <div class="images-view">
    <div class="images-head">
      <div class="images-head__text">
        <p class="images-title">图片管理</p>
        <p class="images-desc">用于笔记插图，支持重命名与删除；单张不超过 10MB</p>
      </div>
      <!-- 2026-12-15 张总验收：上传入口收回右上角按钮，点击弹窗里拖拽/点选 -->
      <yk-button type="primary" class="images-upload-btn" @click="uploadVisible = true">上传图片</yk-button>
    </div>

    <!-- 图片网格卡 -->
    <div class="images-card">
      <div class="images-grid" v-if="files.length">
        <div class="file-item" v-for="f in files" :key="f.id">
          <div class="file-item__img">
            <img :src="fileUrl(f.url)" :alt="f.file_name" loading="lazy" @click="preview(f)" />
            <IconModifyOutline class="files__tool-rename" title="重命名" @click="openRename(f)" />
            <IconDeleteOutline class="files__tool-delete" title="删除" @click="removeFile(f)" />
          </div>
          <!-- 2026-12-15 张总验收：重命名不弹窗，点铅笔后文件名就地变输入框；
               Enter 保存 / Esc 取消 / 失焦静默保存（空名或非法名失焦则恢复原样） -->
          <input
            v-if="renamingId === f.id"
            :ref="setRenameInput"
            class="file-item__name-input"
            v-model="renameValue"
            maxlength="120"
            @keydown.enter.prevent="confirmRename(false)"
            @keydown.esc.prevent="cancelRename"
            @blur="confirmRename(true)"
          />
          <p v-else class="file-item__name-file" :title="f.file_name">{{ f.file_name }}{{ f.format ? '.' + f.format : '' }}</p>
        </div>
      </div>
      <div class="files_empty" v-else-if="loaded">
        <yk-empty description="这里还没有文件，点右上角「上传图片」" type="secondary"></yk-empty>
      </div>
      <div class="pagination" v-show="count / pageSize > 1">
        <yk-pagination :total="count" size="m" :default-page-size="pageSize" @change="changePage"></yk-pagination>
      </div>
    </div>

    <!-- 上传弹窗（2026-12-15 第八轮：窄弹窗 size=s 520px；点击选文件 / 拖拽图片，可一次多张，
         全部传完自动关弹窗，新图已在列表第一页） -->
    <yk-modal v-model="uploadVisible" title="上传图片" size="s" :show-footer="false">
      <UploadBox
        class="images-upload"
        list-type="none"
        :draggable="true"
        accept="image/*"
        :multiple="true"
        :maxSize="10"
        desc="单张不超过 10MB，可一次多张"
        @success="onUploaded"
      />
    </yk-modal>

    <!-- 图片预览弹窗：页面中间看大图，点遮罩或 × 关闭 -->
    <Teleport to="body">
      <div class="img-preview" v-if="previewFile" @click.self="closePreview">
        <button class="img-preview__close" @click="closePreview">×</button>
        <img class="img-preview__img" :src="fileUrl(previewFile.url)" :alt="previewFile.file_name" />
        <p class="img-preview__name">{{ previewFile.file_name }}{{ previewFile.format ? '.' + previewFile.format : '' }}</p>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { YkMessage } from '@yike-design/ui'
import UploadBox from '../components/upload/UploadBox.vue'
import { getFileApi, deleteFileApi, renameFileApi } from '../api'
import { fileUrl } from '../utils/env'

// 图片管理（14 画板）：本地文件库的「图片」视图，类名与旧文件页保持一致（e2e 钩子）
const files = ref<any[]>([])
const count = ref(0)
const loaded = ref(false)
const pageSize = 16
const nowPage = ref(1)

const getData = (withCount = true) => {
  getFileApi({ pageSize, nowPage: nowPage.value, subsetId: -1, count: withCount }).then((res: any) => {
    if (res && res.code === 200) {
      files.value = res.data.list || []
      if (withCount) count.value = res.data.count || 0
      loaded.value = true
    }
  })
}

// 上传弹窗：每张传成功就刷新列表回第一页；多张连传时每张间隔很短，
// 防抖 900ms——最后一张传完 900ms 内没有新成功事件 = 这批传完了，自动关弹窗
const uploadVisible = ref(false)
let uploadCloseTimer: ReturnType<typeof setTimeout> | null = null

const onUploaded = () => {
  nowPage.value = 1
  getData()
  if (uploadCloseTimer) clearTimeout(uploadCloseTimer)
  uploadCloseTimer = setTimeout(() => {
    uploadVisible.value = false
    uploadCloseTimer = null
  }, 900)
}

const removeFile = (f: any) => {
  deleteFileApi({ filesId: f.id, filesUrl: f.url }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ type: 'success', message: '删除成功' })
      // 当前页删空了就退回上一页
      if (files.value.length <= 1 && nowPage.value > 1) nowPage.value -= 1
      getData()
    } else {
      YkMessage({ type: 'error', message: res.message || '删除失败' })
    }
  })
}

// 重命名（就地编辑）：只改显示名 file_name，物理文件与后缀不动
const renamingId = ref<number | null>(null)
const renameValue = ref('')
const renameSaving = ref(false)
let renameInputEl: HTMLInputElement | null = null

const setRenameInput = (el: any) => {
  if (el) renameInputEl = el as HTMLInputElement
}

const openRename = (f: any) => {
  renamingId.value = f.id
  renameValue.value = f.file_name
  nextTick(() => {
    renameInputEl?.focus()
    renameInputEl?.select() // file_name 不含后缀，全选方便直接覆盖输入
  })
}

const cancelRename = () => {
  renamingId.value = null
}

// fromBlur=true：失焦场景，空名/非法名静默恢复原样不打扰；回车场景则提示并保持编辑
const confirmRename = (fromBlur = false) => {
  if (renamingId.value === null || renameSaving.value) return
  const target = files.value.find((x: any) => x.id === renamingId.value)
  if (!target) { renamingId.value = null; return }
  const name = renameValue.value.trim()
  if (!name) {
    if (fromBlur) { renamingId.value = null; return }
    YkMessage({ type: 'warning', message: '文件名不能为空' })
    return
  }
  if (name === target.file_name) { renamingId.value = null; return }
  if (/[/\\]/.test(name)) {
    if (fromBlur) { renamingId.value = null; return }
    YkMessage({ type: 'warning', message: '文件名不能包含 / 或 \\' })
    return
  }
  renameSaving.value = true
  renameFileApi({ filesId: target.id, name })
    .then((res: any) => {
      if (res && res.code === 200) {
        YkMessage({ type: 'success', message: '重命名成功' })
        renamingId.value = null
        getData(false)
      } else {
        YkMessage({ type: 'error', message: res.message || '重命名失败' })
      }
    })
    .finally(() => {
      renameSaving.value = false
    })
}

const changePage = (e: number) => {
  nowPage.value = e
  getData(false)
}

// 点击大图：页面中间弹窗预览（不再新开浏览器标签页）
const previewFile = ref<any>(null)

const preview = (f: any) => {
  previewFile.value = f
}

const closePreview = () => {
  previewFile.value = null
}

onMounted(() => getData())
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.images-view {
  width: 100%;
}

.images-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-bottom: 16px;

  &__text {
    line-height: 1.4;
  }
}

.images-title {
  font-size: 20px;
  font-weight: 700;
}

.images-desc {
  font-size: 14px;
  color: rgba(30, 32, 37, 0.48);
  margin-top: 6px;
}

.images-card {
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: 24px;
  min-height: 320px;
}

/* 上传弹窗里：UploadBox 默认 inline-flex 会收缩，拉满宽度让拖拽区占满弹窗内容区 */
.images-upload {
  display: block;

  :deep(.upload-box__drop) {
    width: 100%;
  }
}

/* 设计稿：白卡内 4 列网格 */
.images-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 24px;
}

.file-item {
  min-width: 0;

  &__img {
    position: relative;
    aspect-ratio: 1;
    border-radius: @radius-s;
    overflow: hidden;
    background: #f0f2f5;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      cursor: zoom-in;
    }

    .files__tool-delete,
    .files__tool-rename {
      position: absolute;
      bottom: 8px;
      width: 32px;
      height: 32px;
      padding: 7px;
      box-sizing: border-box;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.85);
      color: rgba(30, 32, 37, 0.64);
      cursor: pointer;
      opacity: 0;
      transition: opacity 0.2s;
    }

    .files__tool-delete {
      right: 8px;

      &:hover {
        color: #fa5247;
      }
    }

    /* 重命名按钮挨着删除，统一从右往左排 */
    .files__tool-rename {
      right: 48px;

      &:hover {
        color: @moyu-blue;
      }
    }

    &:hover .files__tool-delete,
    &:hover .files__tool-rename {
      opacity: 1;
    }
  }

  &__name-file {
    margin-top: 10px;
    font-size: 14px;
    line-height: 22px; /* 与就地编辑框同高，切换不跳动 */
    color: rgba(30, 32, 37, 0.72);
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 重命名就地编辑框：与文件名同位同行高，蓝框提示正在编辑 */
  &__name-input {
    margin-top: 10px;
    width: 100%;
    height: 22px;
    box-sizing: border-box;
    padding: 0 6px;
    font-size: 14px;
    color: #1e2025;
    text-align: center;
    border: 1px solid @moyu-blue;
    border-radius: 6px;
    outline: none;
  }
}

.files_empty {
  height: 320px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: @space-m 0 0;
}
</style>

<!-- 预览弹窗 Teleport 到 body，scoped 够不着，单独走全局样式 -->
<style lang="less">
.img-preview {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.72);
  cursor: zoom-out;

  &__img {
    max-width: 82vw;
    max-height: 78vh;
    object-fit: contain;
    border-radius: 8px;
    box-shadow: 0 8px 40px rgba(0, 0, 0, 0.4);
    cursor: default;
  }

  &__name {
    margin-top: 14px;
    font-size: 15px;
    color: rgba(255, 255, 255, 0.85);
  }

  &__close {
    position: absolute;
    top: 20px;
    right: 24px;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.14);
    color: #fff;
    font-size: 24px;
    line-height: 1;
    cursor: pointer;

    &:hover {
      background: rgba(255, 255, 255, 0.28);
    }
  }
}
</style>
