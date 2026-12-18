<template>
  <div class="edit-photo">
    <UploadBox
      v-model="fileList"
      draggable
      :multiple="true"
      accept="image/*"
      list-type="none"
      @success="syncContent"
      @remove="removePhoto"
    />
    <div class="waterfall">
      <div class="waterfall__item" v-for="item in fileList" :key="item.uid">
        <img :src="fileUrl(item.url)" loading="lazy" decoding="async">
        <IconStarFill class="waterfall__item--cover" v-show="item.id === coverIndex"/>
        <yk-space size="ss">
          <p class="waterfall__item--tool" v-show="item.id != coverIndex" @click="changeCover(item)" >设为封面</p>
          <IconDeleteOutline class="waterfall__item--delete" @click="removePhoto(item)"></IconDeleteOutline>
        </yk-space>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { fileUrl } from '../../utils/env'
import { useFile } from '../../hooks/files'
import UploadBox, { type UploadFile } from '../upload/UploadBox.vue'

const props = defineProps(['cover','content'])

const emits = defineEmits(['cover','editors'])

type Photo = UploadFile & { id: number }

const fileList = ref<Photo[]>([])

// 封面（记录的是 file 表的 id；历史数据没有 id 时用 -1）
const coverIndex = ref<number>(-1)

// 设为封面
const changeCover = (e: Photo) => {
  coverIndex.value = e.id
  emits('cover', e.url)
}

// 删除
const { deleteFile } = useFile()

const removePhoto = (e: Photo) => {
  fileList.value = fileList.value.filter((obj) => obj.uid !== e.uid)
  // 刚上传还没保存的图片顺手删掉后端记录；历史数据没有 file id 就只动前端
  if (e.id) deleteFile({ id: e.id, url: e.url })
  if (coverIndex.value === e.id) {
    const next = fileList.value[0]
    coverIndex.value = next ? next.id : -1
    emits('cover', next ? next.url : '')
  }
  syncContent()
}

// 内容格式：JSON 串用空格拼接（与库里的历史格式保持一致）
const syncContent = () => {
  emits('editors', fileList.value.map((obj) => JSON.stringify({ id: obj.id, url: obj.url })).join(' '))
}

watch(
  () => props.content,
  (e) => {
    if (!e) {
      fileList.value = []
      coverIndex.value = -1
      return
    }
    const list: Photo[] = []
    for (const piece of e.split(' ')) {
      if (!piece.trim()) continue
      try {
        const parsed = JSON.parse(piece)
        if (!parsed?.url) continue
        list.push({
          id: Number(parsed.id) || 0,
          url: String(parsed.url),
          name: String(parsed.url).split('/').pop() || 'image.jpg',
          status: 'success',
          uid: parsed.id || list.length + 1,
        })
      } catch (error) {
        // 内容里有脏数据就跳过这一张，不让整个编辑页白屏
      }
    }
    fileList.value = list
    coverIndex.value = -1
    if (props.cover) {
      const current = list.find((file) => file.url === props.cover)
      if (current) coverIndex.value = current.id
    }
  },
  { immediate: true }
)

// 新上传的图片自动成为第一张封面
watch(fileList, (list) => {
  const first = list[0]
  if (coverIndex.value === -1 && first) {
    coverIndex.value = first.id
    emits('cover', first.url)
  }
})
</script>

<style lang="less" scoped>
.edit-photo {
  background: @bg-color-l;
  border-radius: @radius-m;
  padding:@space-xl;
  width: 100%;
  min-height: 660px;
  box-sizing: border-box;
}
.waterfall{
  width: 100%;
  column-count: 3;
  column-gap: @space-xl;
  padding-top:32px;

  &__item{
    position: relative;
    margin-bottom: @space-xl;
    border-radius: @radius-m;
    overflow: hidden;
    line-height: 0%;
    break-inside: avoid;

    img{
      width: 100%;
      display: block;
    }

    .yk-space{
      position:absolute;
      top:@space-l;
      right: @space-l;
    }

    &--cover{
      position: absolute;
      top: @space-l;
      left: @space-l;
      width: 24px;
      height: 24px;
      color: @pcolor;
    }

    &--tool{
      line-height: 32px;
      padding:0 @space-m;
      border-radius: @radius-m;
      background: rgba(255,255,255,0.56);
      color: @pcolor;//黄色
      cursor: pointer;
      transition: all @animatb;
      opacity: 0;// 初始透明度为0 隐藏起来

      &:hover{
      background: rgba(255,255,255,0.8);
      backdrop-filter: blur(2px);// 模糊背景
      }
    }
      &--delete{
      width: 32px;
      height: 32px;
      border-radius: @radius-m;
      padding:9px;// 内边距
      box-sizing: border-box;
      background: rgba(255,255,255,0.56);
      color: @font-color-s;
      cursor: pointer;
      transition: all @animatb;
      opacity: 0;// 初始透明度为0 隐藏起来

      &:hover{
      color: @ecolor;//红色
      background: rgba(255,255,255,0.8);
      backdrop-filter: blur(2px);// 模糊背景
      }
    }
    &:hover{
      .waterfall__item--tool{
        opacity: 1;// 鼠标悬停时显示
      }
      .waterfall__item--delete{
        opacity: 1;// 鼠标悬停时显示
      }
    }
  }
}
</style>
