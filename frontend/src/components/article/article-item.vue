<template>
  <div class="article-item">
    <div class="article-item__cover">
      <yk-image v-if="cover" :src="cover" width="160" height="120" :is-lazy="true" :preview="false" fit="cover"/>
      <!-- 纯文字笔记没有封面：放个占位图，别让 yk-image 显示「加载失败」的图标 -->
      <div v-else class="article-item__placeholder">
        <IconImageFill />
      </div>
      <p class="article-item__unpublish" v-if="props.data?.state == 0">未发布</p>
    </div>
    <div class="article-item__main">
      <p class="article-item__title" v-html="title"></p>
      <p class="article-item__introduce" v-html="introduce"></p>
      <div class="article-item__data">
        <yk-space size="l">
          <yk-text type="secondary"><!-- 二级字体颜色 -->
            {{subsetStore.subsetName(props.data?.subsetId)}}
            <yk-text type="secondary" v-if="labels.length > 0">
            /
            <span v-for="item in labels" :key="item" style="padding-right: 4px;">{{item}}</span>
            </yk-text>
          </yk-text>
          <yk-text type="third">{{ moment(props.data?.moment!) }}</yk-text>
          <yk-space>
            <yk-text type="third">
              <IconEyeOutline/>
              {{props.data?.views}}
            </yk-text>
            <yk-text type="third">
              <IconLikeOutline/>
              {{props.data?.praise}}
            </yk-text>
            <yk-text type="third">
              <IconCommentOutline/>
              {{props.data?.comment}}
            </yk-text>
          </yk-space>
        </yk-space>
        <yk-space class="article-item__control" size="xl">
          <yk-tooltip placement="top" title="发布" v-if="props.data?.state===0">
            <IconSendOutline @click="updateState(1)"/>
          </yk-tooltip>
          <yk-tooltip placement="top" title="撤回" v-if="props.data?.state===1">
            <IconRevokeOutline @click="updateState(0)"/>
          </yk-tooltip>
          <yk-tooltip placement="top" title="编辑" >
            <IconFillOutline @click="updateArticle"/>
          </yk-tooltip>
          <yk-popconfirm trigger="click" placement="top" title="确定删除" content="删除将不可恢复"
          @confirm="deleteArticle(props.data!.id)">
              <IconDeleteOutline/>
          </yk-popconfirm>
        </yk-space>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ArticleData } from '../../utils/interface';
import {computed,ref,watch} from 'vue'
import { useSubsetStore } from '../../store/subset';
import { moment } from '../../utils/moment';
import {useRouter} from 'vue-router'
import { highlightKeywords } from '../../utils/highlight'
import { fileUrl } from '../../utils/env'
import { IconImageFill } from '@yike-design/ui/es/components/svg-icon'

const router=useRouter()

// store
const subsetStore=useSubsetStore()

type ArticleItemProps={
  data?:ArticleData;
  searchTerm?:string;
}

const props=withDefaults(defineProps<ArticleItemProps>(),{
})

const emits=defineEmits(['delete','state'])

// 封面地址（库里可能存文件名，也可能存完整地址，统一走 fileUrl）
const cover=computed(()=>fileUrl(props.data?.cover))

// 标签（接口返回数组；兼容历史的逗号串，避免 v-for 把字符串拆成单个字符）
const labels=computed<string[]>(()=>{
  const raw:unknown=props.data?.label
  if(Array.isArray(raw)) return raw.map(s=>String(s).trim()).filter(Boolean)
  return typeof raw==='string' ? raw.split(',').map(s=>s.trim()).filter(Boolean) : []
})

// 删除笔记
const deleteArticle=(id:number)=>{
  emits('delete',id)
}

// 修改状态
const updateState=(e:number)=>{
  emits('state',{id:props.data!.id,state:e})
}

// 修改编辑笔记
const updateArticle=()=>{
  router.push({
    path:'editarticle',
    query:{
      id:props.data!.id,
    }
  })
}

// 高亮标题和简介（没有关键词时也要经过转义，因为是用 v-html 渲染的）
const introduce = ref(highlightKeywords(props.data?.introduce || ''))
const title = ref(highlightKeywords(props.data?.title || ''))
const heightLight = (key?: string) => {
  introduce.value = highlightKeywords(props.data?.introduce || '', key)
  title.value = highlightKeywords(props.data?.title || '', key)
}

watch(
  () => props.searchTerm,
  (e) => {
    heightLight(e)
  }
)
</script>

<style lang="less" scoped>
.article-item{
  border-radius: @radius-m;
  background: @bg-color-l;
  padding: @space-xl;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  gap: @space-xl;
  align-items: flex-start;
  &__main{
    flex: 1;
    min-width: 0;// 允许在 flex 里收缩，标题过长时才会出省略号
  }
  &__cover{
    position: relative;
    border-radius: @radius-m;
    overflow: hidden;// 隐藏超出部分
    width: 160px;
    height: 120px;
    flex: none;
  }
  &__placeholder{
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: @bg-color-m;
    color: @font-color-s;
    opacity: 0.6;
    .yk-icon{
      width: 36px;
      height: 36px;
    }
  }
  &__unpublish{
    position: absolute;
    bottom: 0;
    width: 100%;
    text-align: center;
    background: rgba(43, 90, 237, 0.8);
    line-height: 36px;
    color: @white;// 白色字体
    font-weight: 600;
  }
  &__title{
    font-size: 22px;
    font-weight: 600;
    padding-bottom: @space-s;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  &__introduce{
    font-size: 18px; line-height: 1.5;;// 引入字体大小m
    height: 48px;
    overflow: hidden;
    display:-webkit-box;// 限制显示行数
    -webkit-line-clamp:2;// 显示两行
    line-clamp:2;// 标准属性，兼容性
    -webkit-box-orient:vertical;// 垂直方向
    text-overflow:ellipsis;// 超出部分显示省略号
    color:@font-color-l;
    margin-bottom: @space-m;// 下外边距
    max-width: 720px;// 最大宽度
  }
  &__data{
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  &__control{
    .yk-icon{
      width: 20px;
      height: 20px;
      color: @font-color-s;
      cursor: pointer;
      &:hover{
        color: @pcolor;
      }
    }
  }
}
</style>