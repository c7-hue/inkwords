<template>
  <div class="diary-item">
    <div class="diary-item_toptitle">
      <div class="diary-item__head">
        <p class="diary-item_title">
          <span v-html="title"></span>
          <img v-if="weatherIcon" :src="weatherIcon" :alt="weatherName || ''" style="width: 16px; height: 16px; margin-left: 8px;">
        </p>
        <yk-text type="third">{{ props.data?.moment ? momentl(props.data.moment) : '' }}</yk-text>
      </div>
      <yk-popconfirm trigger="click" placement="top" title="确定删除" content="删除将不可恢复"
        @confirm="deletediary(props.data!.id)">
        <IconDeleteOutline class="diary-item__delete"/>
      </yk-popconfirm>
    </div>
    <yk-text v-html="content" class="diary-item__content"/>
    <div class="images" v-if="images.length">
      <yk-image-preview-group :src-list="images" width="80px" height="80px" fit="cover">
      </yk-image-preview-group>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DiaryDate } from '../../utils/interface';
import { computed, ref, watch } from 'vue'
import { momentl } from '../../utils/moment';
import { weather } from '../../utils/weather';
import { fileUrl } from '../../utils/env'
import { highlightKeywords } from '../../utils/highlight'

type diaryItemProps={
  data?:DiaryDate;
  searchTerm?:string;
}

const props=withDefaults(defineProps<diaryItemProps>(),{
})

// 图片：库里存的是空格分隔的 JSON 串（{"url":"xxx.jpg"}）
const images = computed<string[]>(() => {
  const picture = props.data?.picture
  if (!picture) return []
  const list: string[] = []
  for (const piece of String(picture).split(' ')) {
    if (!piece.trim()) continue
    try {
      const parsed = JSON.parse(piece)
      if (parsed?.url) list.push(fileUrl(String(parsed.url)))
    } catch (error) {
      // 脏数据跳过这一张
    }
  }
  return list
})

const emits=defineEmits(['delete'])

// 删除
const deletediary=(id:number)=>{
  emits('delete',id)
}

// 天气：没选天气（null/undefined）就不显示图标
const weatherItem = computed(() => {
  const id = props.data?.weather_id
  if (id === undefined || id === null) return undefined
  return weather.find((item) => item.id === Number(id))
})
const weatherIcon = computed(() => weatherItem.value?.icon)
const weatherName = computed(() => weatherItem.value?.name)

// 高亮标题和内容（内容按纯文本转义后再高亮，换行靠 CSS pre-wrap 保留）
const content = ref(highlightKeywords(props.data?.content || ''))
const title = ref(highlightKeywords(props.data?.title || '', props.searchTerm))

const heightLight = (key?: string) => {
  content.value = highlightKeywords(props.data?.content || '', key)
  title.value = highlightKeywords(props.data?.title || '', key)
}

watch(
  () => props.searchTerm,
  (e) => {
    heightLight(e)
  }
)

watch(
  () => props.data,
  () => {
    heightLight(props.searchTerm)
  }
)

</script>

<style lang="less" scoped>
.diary-item{
  border-radius: @radius-m;
  background: @bg-color-l;
  padding:@space-xl;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: @space-l;

  &_toptitle{
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: @space-s;
    width: 100%;
  }

  &__head{
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  &_title{
    font-size: 22px;
    font-weight: 600;
    display: flex;
    align-items: center;
    margin: 0;
    img{
      margin-right: @space-s;
    }
  }

  &__content{
    white-space: pre-wrap;
    word-break: break-word;
    line-height: 1.8;
  }

  &__delete{
    flex: none;
    width: 20px;
    height: 20px;
    padding: 2px;
    color: @font-color-s;
    transition: color @animatb;
    display: none;
    &:hover{
      color: @font-color-l;
    }
  }
  &:hover{
    .diary-item__delete{
      display: block;
    }
  }
}
</style>

<style lang="less" scoped>
.images{
  .yk-space{
    gap:@space-s;
  }
  .yk-image{
    border-radius: 8px;
  }
}
.diary-item{
  .highlight{
    font-weight: 600;
  }
}
</style>
