<template>
  <!-- 卡片用普通 flex 列：yk-space 默认 align=start 会让子元素按内容收缩，标题行和底部数据对不齐 -->
  <div class="gallery-item">
    <div class="gallery-item__image">
      <div class="gallery-item__cover">
        <yk-image :src="cover" width="238" height="160" :is-lazy="true" :preview="false" fit="cover" />
      </div>
      <!-- 封面下面固定三格缩略图，取内容里前三张图；没有图的那一格留空 -->
      <div class="gallery-item__thumbs">
        <div v-for="index in 3" :key="index" class="gallery-item__thumb" :class="`gallery-item__thumb--${index}`">
          <yk-image v-if="thumbs[index - 1]" :src="thumbs[index - 1]" width="78" height="78" :is-lazy="true"
            :preview="false" fit="cover" />
        </div>
      </div>
      <div class="gallery-item__control">
        <IconFillOutline @click="updateGallery" />
        <yk-popconfirm trigger="click" placement="top" title="确定删除" content="删除将不可恢复"
          @confirm="deletegallery(props.data!.id)">
          <IconDeleteOutline />
        </yk-popconfirm>
      </div>
    </div>
    <p class="gallery-item__title" v-html="title"></p>
    <div class="gallery-item__data">
      <yk-text type="third">查看 {{ props.data?.views ?? 0 }}</yk-text>
      <yk-text type="third">喜欢 {{ props.data?.praise ?? 0 }}</yk-text>
      <yk-text type="third">{{ moment(props.data?.moment!) }}</yk-text>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ArticleData } from '../../utils/interface';
import { ref, watch, computed } from 'vue'
import { moment } from '../../utils/moment';
import { fileUrl } from '../../utils/env'
import router from '../../router'
import { highlightKeywords } from '../../utils/highlight'

type galleryItemProps = {
  data?: ArticleData;
  searchTerm?: string;
}
const props = defineProps<galleryItemProps>()

const emits = defineEmits(['delete', 'state'])

// 封面地址（库里可能存文件名，也可能存完整地址，统一走 fileUrl）
const cover = computed(() => fileUrl(props.data?.cover))

// 内容里的图片地址：content 是多个 {"url":"..."} 用空格拼起来的，解析不了的历史数据直接跳过
const thumbs = computed<string[]>(() => {
  const raw = String(props.data?.content || '').trim()
  if (!raw) return []
  const list: string[] = []
  for (const part of raw.split(' ')) {
    if (!part) continue
    try {
      const parsed = JSON.parse(part)
      const url = typeof parsed === 'string' ? parsed : parsed?.url
      if (url) list.push(fileUrl(url))
    } catch {
      // 不是 JSON 的旧记录按纯文件名处理
      list.push(fileUrl(part))
    }
  }
  return list.slice(0, 3)
})

// 删除
const deletegallery = (id: number) => {
  emits('delete', id)
}
// 编辑
const updateGallery = () => {
  router.push({
    path: '/editgallery',
    query: {
      id: props.data!.id,
    }
  })
}

// 标题高亮：highlightKeywords 会先转义再包 <span>，所以可以安全地用 v-html
const title = ref(highlightKeywords(props.data?.title ?? '', props.searchTerm))
watch(
  () => [props.data?.title, props.searchTerm] as const,
  ([text, key]) => {
    title.value = highlightKeywords(text ?? '', key)
  }
)
</script>

<style lang="less" scoped>
.gallery-item{
  border-radius: @radius-m;
  background: @bg-color-l;
  width: 238px;
  box-sizing: border-box;
  &__cover{
    position: relative;
    border-radius: @radius-m @radius-m 0 0;// 上圆角
    overflow: hidden;// 隐藏超出部分
    flex: none;
    padding-bottom: 2px;
  }
  &__thumbs{
    display: flex;
    gap: 2px;
  }
  &__thumb{
    width: 78px;
    height: 78px;
    background: @gray-2;
    overflow: hidden;
    &--1{
      border-radius: 0 0 0 @radius-m;
    }
    &--3{
      border-radius: 0 0 @radius-m 0;// 右下圆角
    }
  }
  &__title{
    font-size: 20px; line-height: 1.4;;// 引入字体大小l  18像素
    margin: 0;
    padding: @space-m @space-s 0;// 上外边距
    font-weight: 600;
    overflow: hidden;
    display: -webkit-box;// 限制显示行数
    -webkit-line-clamp: 1;
    line-clamp: 1; // 显示一行
    -webkit-box-orient:vertical;// 垂直方向
    text-overflow:ellipsis;// 超出部分显示省略号
  }
  &__data{
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-sizing: border-box;
    padding: @space-s @space-s @space-m;
  }
  &__control{
    position:absolute;// 绝对定位
    top: @space-l;// 顶部外边距
    right: @space-l;// 右外边距
    display: flex;
    background: rgba(255, 255, 255, 0.56);
    border-radius: @radius-m;
    padding: @space-s;
    opacity: 0;// 初始透明度为0
    &:hover{
        background: rgba(255, 255, 255, 0.64);
        backdrop-filter: blur(2px);
        color: @pcolor;
      }
    .yk-icon{
      width: 24px;
      height: 24px;
      padding: 5px;
      color: @gray;
      cursor: pointer;
      &:hover{
        color: @pcolor;
      }
    }
  }
  &:hover{
      .gallery-item__control{
        opacity: 1;// 悬停时透明度为1
      }
    }
}
</style>

<style lang="less" scoped>
.gallery-item{
  .yk-image__img{
    border-radius: 0;
  }
}
</style>
