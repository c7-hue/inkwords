<template>
  <div class="file-item">
    <div class="file-item__img" :class="{'file-item--selected':props.data?.selected}">
      <yk-image v-if="kind === 'image'" :src="url" width="200" height="200" :is-lazy="true" fit="contain" :preview="false"></yk-image>
      <video v-else-if="kind === 'video'" class="file-item__media" :src="url" preload="metadata" controls></video>
      <div v-else-if="kind === 'audio'" class="file-item__media file-item__media--audio">
        <IconAudioFileOutline class="file-item__media-icon" />
        <audio :src="url" controls preload="none"></audio>
      </div>
      <a v-else class="file-item__media file-item__media--file" :href="url" target="_blank" rel="noopener">
        <IconFileOutline class="file-item__media-icon" />
        <span>{{ props.data?.format }}</span>
      </a>
      <yk-space class="file-item__img--tool" size="s">
        <IconDeleteOutline class="files__tool-delete" @click="deleteFile"/>
               <yk-popconfirm
      title="选择分组" placement="bottomRight" @cancel="cancel" @confirm="confirm">
        <IconSwitchOutline class="files__tool-switch"/>
      <template #content>
        <yk-scrollbar ref="scrollbar" height="148px" class="subset">
          <div v-for="item in subsetStore.data" :key="item.id" class="subset__item"
          :class="{'subset-selected':subsetSelectedId==item.id}"
          @click="changeOption(item.id)"
          >
            {{ item.name }} {{ item.value }}
          </div>
        </yk-scrollbar>
      </template>
    </yk-popconfirm>
      </yk-space>
      <div class="file-item__img--check" @click="checkFile">
        <IconTickMinOutline style="color:#fff;font-size: 26px"/>
      </div>
    </div>
    <div class="file-item__name">
    <p class="file-item__name-file">{{ name }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type { FileData } from '../../utils/interface';
import { useSubsetStore } from '../../store/subset';
import { fileUrl } from '../../utils/env'
import './files.less'

//store
const subsetStore = useSubsetStore();

type FileItemProps={
  data:FileData
}

const props=withDefaults(defineProps<FileItemProps>(),{})

const emits=defineEmits(['changeSubsetId','delete','selected'])

const IMAGE_EXTS = ['jpg','jpeg','png','gif','webp','bmp','avif']
const VIDEO_EXTS = ['mp4','webm','mov','m4v']
const AUDIO_EXTS = ['mp3','wav','ogg','m4a','flac','aac']

// 按后端记录的扩展名决定用图片 / 视频 / 音频 / 附件哪种方式展示
const ext = computed(() => String(props.data?.format || '').toLowerCase())
const kind = computed(() => {
  if (IMAGE_EXTS.includes(ext.value)) return 'image'
  if (VIDEO_EXTS.includes(ext.value)) return 'video'
  if (AUDIO_EXTS.includes(ext.value)) return 'audio'
  return 'file'
})

// 文件地址
const url = computed(() => fileUrl(props.data?.url))

// 展示名：原文件名 + 扩展名
const name = computed(() => {
  const fileName = props.data?.file_name
  if (!fileName) return props.data?.url || ''
  return ext.value ? `${fileName}.${ext.value}` : fileName
})

//分类选择
const subsetSelectedId=ref<number | string>(props.data?.subset_id ?? 0);
//切换 分组
const changeOption=(e:number | string)=>{
  subsetSelectedId.value=e;
}

function cancel() {
  // 关掉弹层即可
}
function confirm() {
  //如果当前选择与之前不同时
  if(subsetSelectedId.value!=props.data?.subset_id){
    let data={
      id:props.data?.id,
      subsetId:subsetSelectedId.value,
    }
    // 触发事件
    emits('changeSubsetId',data);
  }
}
//删除
const deleteFile=()=>{
  emits('delete',props.data?.id,props.data?.url);
}
//选择
const checkFile=(event: Event)=>{
  event.stopPropagation(); // 阻止事件冒泡

  emits('selected',props.data);
}

</script>

<style scoped lang="less">
.file-item{
  &__img{
    position:relative;
    width: 200px;
    height: 200px;
    border-radius:@radius-s;
    border:2px solid @bg-color-l;
    box-sizing: border-box;
    background: @bg-color-m;
    &--tool{
      position:absolute;
      right:@space-s;
      bottom:@space-s;
      opacity: 0;// 初始时隐藏
      .yk-icon{
        width: 32px;
        height: 32px;
        padding:8px;
        box-sizing: border-box;
        background: rgba(255,255,255,0.56);
        border-radius:@radius-m;
        transition: all @animatb;// 过渡动画
        cursor: pointer;// 指针形状

        &:hover{
          color:@pcolor;
          background: rgba(255,255,255,0.72);
          backdrop-filter: blur(2px);// 模糊背景
        }
      }
    }

    &--check{
      width: 26px;
      height: 26px;
      border-radius:@radius-s;
      background: rgba(0, 0, 0, 0.5);
      position: absolute;
      left: @space-s;
      top:@space-s;
      cursor: pointer;// 指针形状
      border:1px solid rgba(255,255,255,0.8);// 白色边框
      opacity: 0.7; // 初始时更明显
      z-index: 10; // 确保勾选框在最上层
      pointer-events: auto; // 确保可以点击
      transition: all @animatb;
      .yk-icon{
        opacity: 0; // 初始时隐藏图标
        transition: opacity @animatb;
      }

      &:hover {
        opacity: 1;
        background: @pcolor;
        transform: scale(1.1);
        border-color: @pcolor;
      }
    }
  }

  // 视频 / 音频 / 附件的占位
  &__media{
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: @space-s;
    border-radius: @radius-s;
    overflow: hidden;
    color: @font-color-s;
    text-decoration: none;

    &--audio audio{
      width: 90%;
    }

    &--file:hover{
      color: @pcolor;
    }
  }

  &__media-icon{
    width: 40px;
    height: 40px;
  }

  &:hover{
    background: @pcolor-1;
    .file-item__img--tool{
      opacity: 1;// 悬停时显示
    }
    .file-item__img--check{
      opacity: 1;// 悬停时显示
      .yk-icon{
        opacity: 1;// 悬停时显示图标
      }
    }
  }

  &--selected{
    background: @pcolor-1;
    border:2px solid @pcolor-3;

    .file-item__img--check{
      opacity: 1;
      .yk-icon{
        opacity: 1;
      }
    }
    .file-item__img--tool{
      opacity: 0;
    }
     &:hover{
      .file-item__img--tool{
      opacity: 0;// 悬停时显示
     }
   }
  }

  &__name{
    padding-top:@space-l;
    display:flex;
    justify-content: center;
    &-file{
        overflow: hidden;
        display:-webkit-box;
        -webkit-line-clamp:1;
        line-clamp:1;
        -webkit-box-orient:vertical;
        text-overflow:ellipsis;
    }
  }
}
</style>
