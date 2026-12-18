<template>
  <div class="upload-box" :class="{ 'upload-box--draggable': draggable }">
    <input
      ref="inputRef"
      type="file"
      class="upload-box__input"
      :accept="accept"
      :multiple="multiple"
      @change="onPick"
    />

    <!-- 拖拽上传区 -->
    <div
      v-if="draggable"
      class="upload-box__drop"
      :class="{ 'is-over': dragOver }"
      @click="pick"
      @dragover.prevent="dragOver = true"
      @dragleave.prevent="dragOver = false"
      @drop.prevent="onDrop"
    >
      <IconUpload2Outline class="upload-box__drop-icon" />
      <p class="upload-box__drop-title">点击或拖拽{{ kindWord }}到此处上传</p>
      <span class="upload-box__drop-desc">{{ desc || `单个文件不超过 ${maxSize}M` }}</span>
    </div>

    <!-- 缩略图列表 -->
    <div v-if="listType === 'picture'" class="upload-box__list">
      <div v-for="(file, index) in modelValue" :key="file.uid ?? file.id" class="upload-box__item">
        <img :src="fileUrl(file.url)" :alt="file.name" loading="lazy" @click="preview(index)" />
        <span class="upload-box__remove" title="移除" @click.stop="remove(index)"><IconCloseOutline /></span>
      </div>
      <div v-if="uploading" class="upload-box__item upload-box__item--loading"><yk-spinner /></div>
      <div v-else-if="canAdd && !draggable" class="upload-box__trigger" @click="pick">
        <IconPlusOutline />
        <span v-if="desc" class="upload-box__trigger-desc">{{ desc }}</span>
      </div>
    </div>

    <!-- 按钮触发（不维护列表） -->
    <div v-if="listType === 'none' && !draggable" class="upload-box__button" @click="pick">
      <slot>
        <yk-button type="secondary" :loading="uploading > 0">上传文件</yk-button>
      </slot>
    </div>

    <yk-image-preview-group
      v-model:visible="previewVisible"
      v-model:current="previewIndex"
      :src-list="previewList"
      :is-render="false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { YkMessage } from '@yike-design/ui'
import { uploadFileApi } from '../../api'
import { fileUrl } from '../../utils/env'
import { useCode } from '../../hooks/code'

// 组件库自带的 yk-upload 不带登录 token（后端 /upload 需要鉴权），且只认 HTTP 200，
// 所以统一走 axios 实例上传（自动带 Authorization），这里自己维护列表与进度
export type UploadFile = {
  id: number
  url: string
  name: string
  size?: number
  status: string
  uid: number
}

type Props = {
  // 不传 v-model 也可以当纯上传按钮用（list-type="none"）
  modelValue?: UploadFile[]
  accept?: string
  multiple?: boolean
  maxSize?: number // 单位 MB，与后端 20M 限制一致
  limit?: number // 最多保留几个文件，0 不限
  draggable?: boolean
  listType?: 'picture' | 'none'
  desc?: string
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: () => [],
  accept: 'image/*',
  multiple: false,
  maxSize: 20,
  limit: 0,
  draggable: false,
  listType: 'picture',
  desc: '',
})

const emits = defineEmits<{
  (e: 'update:modelValue', files: UploadFile[]): void
  (e: 'success', file: UploadFile): void
  (e: 'remove', file: UploadFile, index: number): void
}>()

const { tackleCode } = useCode()
const inputRef = ref<HTMLInputElement>()
const uploading = ref(0)
const dragOver = ref(false)

const previewVisible = ref(false)
const previewIndex = ref(0)

const canAdd = computed(() => !props.limit || props.modelValue.length < props.limit)
const kindWord = computed(() =>
  props.accept.includes('image') && !props.accept.includes('video') ? '图片' : '文件',
)
const previewList = computed(() => props.modelValue.map((file) => fileUrl(file.url)))

const pick = () => {
  if (canAdd.value) inputRef.value?.click()
}

const onPick = (e: Event) => {
  const target = e.target as HTMLInputElement
  const files = Array.from(target.files || [])
  target.value = ''
  upload(files)
}

const onDrop = (e: DragEvent) => {
  dragOver.value = false
  upload(Array.from(e.dataTransfer?.files || []))
}

const upload = async (files: File[]) => {
  // 逐个上传；added 记录本批已加入的文件，避免连续 await 期间 props 还没刷新导致漏加
  const added: UploadFile[] = []
  for (const raw of files) {
    if (!canAdd.value || (props.limit && props.modelValue.length + added.length >= props.limit)) {
      YkMessage({ type: 'warning', message: `最多上传 ${props.limit} 个文件` })
      break
    }
    if (raw.size > props.maxSize * 1024 * 1024) {
      YkMessage({ type: 'warning', message: `${raw.name} 超过 ${props.maxSize}M，已跳过` })
      continue
    }
    const formData = new FormData()
    formData.append('file', raw)
    uploading.value++
    try {
      const res: any = await uploadFileApi(formData)
      if (tackleCode(res.code, res.message)) {
        const file: UploadFile = {
          id: res.data.id,
          url: res.data.url,
          name: raw.name,
          size: res.data.size,
          status: 'success',
          uid: Date.now() + added.length,
        }
        added.push(file)
        emits('update:modelValue', [...props.modelValue, ...added])
        emits('success', file)
      }
    } catch (error) {
      // 请求层已弹出后端返回的错误信息（超限 / 类型不符 / 网络错误）
    } finally {
      uploading.value--
    }
  }
}

const remove = (index: number) => {
  const file = props.modelValue[index]
  if (!file) return
  emits(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index),
  )
  emits('remove', file, index)
}

const preview = (index: number) => {
  previewIndex.value = index
  previewVisible.value = true
}

defineExpose({ pick, uploading })
</script>

<style lang="less" scoped>
.upload-box {
  display: inline-flex;
  flex-direction: column;
  gap: @space-s;

  &__input {
    display: none;
  }

  &__list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__item,
  &__trigger {
    width: 96px;
    height: 96px;
    border-radius: @radius-s;
    overflow: hidden;
    position: relative;
    box-sizing: border-box;
  }

  &__item {
    border: 1px solid @line-color-s;
    background: @bg-color-m no-repeat center / cover;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      cursor: zoom-in;
    }

    &--loading {
      display: flex;
      align-items: center;
      justify-content: center;
      border-style: dashed;
    }
  }

  &__remove {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: none;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    cursor: pointer;

    svg {
      width: 14px;
      height: 14px;
    }
  }

  &__item:hover &__remove {
    display: inline-flex;
  }

  &__trigger {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    border: 1px dashed @gray-4;
    color: @font-color-s;
    cursor: pointer;
    transition: border-color @animatb, color @animatb;

    svg {
      width: 22px;
      height: 22px;
    }

    &:hover {
      border-color: @pcolor;
      color: @pcolor;
    }
  }

  /* 2026-12-15 张总验收（图4）：触发框固定 96x96，「封面 800x600」在 16px 下溢出框外，
     字号降到 13px、允许折行并收紧行距，文字收进虚线框内 */
  &__trigger-desc {
    font-size: 13px;
    line-height: 1.3;
    text-align: center;
    padding: 0 6px;
    word-break: break-all;
  }

  &__drop {
    width: 100%;
    padding: 28px @space-xl;
    border: 1px dashed @gray-4;
    border-radius: @radius-m;
    background: @bg-color-m;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: @space-s;
    color: @font-color-s;
    cursor: pointer;
    transition: border-color @animatb, background @animatb;

    &.is-over {
      border-color: @pcolor;
      background: @pcolor-1;
    }
  }

  &__drop-icon {
    width: 28px;
    height: 28px;
  }

  &__drop-title {
    margin: 0;
    color: @font-color-l;
    font-size: 18px;
  }

  &__drop-desc {
    font-size: 16px;
  }
}
</style>
