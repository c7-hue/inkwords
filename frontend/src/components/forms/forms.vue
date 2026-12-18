<template>
  <div class="form">
    <div class="form__head">
      <input type="text" class="form__title" placeholder="请输入标题" v-model="formatData.title">

      <div class="form__meta" :class="{ 'form__meta--with-cover': props.classify === 0 }">
        <!-- 2026-12-15 张总验收：笔记编辑器表单只要「标题+正文+tag」，选择分类对笔记隐藏（图库保留） -->
        <yk-space align="center" v-show="props.classify !== 0">
          <div class="subset">
            <input type="text" placeholder="选择分类" disabled v-model="subsetName" style="width: 110px;height:28px;"/>
            <IconDownOutline/>
            <yk-dropdown @selected="subsetSelect">
              <yk-dropdown-item v-for="item in subsetList" :key="item.id" :value="item.id">{{ item.name }}</yk-dropdown-item>
            </yk-dropdown>
          </div>
        </yk-space>

        <yk-space align="center" size="s">
          <yk-tag v-for="(tag,index) in formatData.label" :key="tag + '-' + index" closeable shape="round" @close="deleteLabel(tag)">
            {{ tag }}
          </yk-tag>
          <yk-text type="third" @click="showlabel" style="cursor: pointer;white-space: nowrap;" v-show="formatData.label!.length<3">
            插入标签
          </yk-text>
        </yk-space>
      </div>
    </div>
    <!-- 2026-12-15 张总验收：笔记（classify=0）不显示简介框，简介在发布时自动取正文前 50 字；图库（classify=1）保留 -->
    <div v-show="props.classify !== 0" :class="{introduce:props.classify==0}">
      <yk-text-area v-model="formatData.introduce" :max-length="800" placeholder="请输入简介" :auto-size="raw">
      </yk-text-area>
    </div>
    <!-- 2026-12-15 张总验收（第十轮图1）：封面虚线框点击不再直接弹系统文件选择框，
         改为弹出与图片管理同款的窄弹窗（里面可点选/拖拽），传完自动关弹窗；
         已有封面时点缩略图也可开弹窗换图，悬浮出 × 可移除 -->
    <div v-if="$props.classify==0" class="form__cover">
      <div v-if="coverList.length" class="form__cover-item">
        <img :src="fileUrl(coverList[0]?.url || '')" alt="封面" title="点击更换封面" @click="coverModalShow = true" />
        <span class="form__cover-remove" title="移除" @click.stop="coverRemove"><IconCloseOutline /></span>
      </div>
      <div v-else class="form__cover-trigger" @click="coverModalShow = true">
        <IconPlusOutline />
        <span class="form__cover-desc">封面 800x600</span>
      </div>
    </div>
    <yk-modal v-model="coverModalShow" title="上传封面" size="s" :show-footer="false">
      <UploadBox
        class="form__cover-upload"
        list-type="none"
        :draggable="true"
        accept="image/*"
        :limit="1"
        :maxSize="10"
        desc="单张不超过 10MB"
        @success="coverSuccess"
      />
    </yk-modal>
   <yk-modal v-model="visible" title="标签" size="s" :show-footer="false">
    <yk-space dir="vertical" size="l">
      <yk-input v-model="inputValue" placeholder="输入标签后回车确认" style="width: 280px;" @submit="addLabel"></yk-input>
       <yk-space size="s">
         <yk-tag v-for="(tag,index) in formatData.label" :key="tag + '-' + index" closeable shape="round"  @close="deleteLabel(tag)">
            {{ tag }}
          </yk-tag>
       </yk-space>
       <!-- 2026-12-15 张总验收：推荐区=当前用户自己用过的标签（最新用的排最前，最多两行）；
            自定义输入的标签发布入库后，下次打开自动出现在这里 -->
       <div class="form__label-rec" v-if="labelArr.length">
        <yk-tag v-for="(tag,index) in labelArr" :key="tag + '-' + index" shape="round" style="cursor: pointer;" @click="selectLabel(tag)">
            {{ tag }}
          </yk-tag>
       </div>
       <p v-else class="form__label-rec-empty">你还没有用过的标签，输入一个试试吧</p>
    </yk-space>
   </yk-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import { YkMessage } from '@yike-design/ui'
import { useSubset } from '../../hooks/subset'
import { useLabel } from '../../hooks/label'
import { useSubsetStore } from '../../store/subset'
import { useUserStore } from '../../store/user'
import { myLabelsApi } from '../../api'
import UploadBox, { type UploadFile } from '../upload/UploadBox.vue'
import { fileUrl } from '../../utils/env'
import type { FormData } from '../../utils/interface'

type formProps={
  classify:number;
  form?:FormData;
}

const props=withDefaults(defineProps<formProps>(),{
  classify:0,
})

const emits=defineEmits(['formData'])

type AISuggestion = {
  title?: string;
  introduce?: string;
  tags?: string[];
  categoryName?: string;
}

const userStore = useUserStore()
const subsetStore = useSubsetStore()
const { rawSubset } = useSubset()
const { rawlabel, label, inputValue, confirm } = useLabel()

const formatData = ref<FormData>({
  title:"",
  subset_id:undefined,
  label:[],//标签
  introduce:'',//简介
  cover:"",
  classify:props.classify,
})

// 简介行数
const raw=computed(()=>{
  if(props.classify==1){
    return {
      minRows:24,
      maxRows:30
    }
  }else{
    return {
      minRows:4,
      maxRows:10
    }
  }
})

// ==================== 分类 ====================
const subsetName = ref('')
const subsetList = ref<any>()

// 选择分类
const subsetSelect = (e:number)=>{
  formatData.value.subset_id = e
  syncSubsetName()
}

// 按当前 subset_id 回显分类名称
const syncSubsetName = () => {
  const current = subsetList.value?.find((item: any) => item.id === formatData.value.subset_id)
  subsetName.value = current ? (current.name || current.subset_name || '') : ''
}

watch(
  ()=>subsetStore.data,
  (e)=>{
    subsetList.value=e
    syncSubsetName()
  } ,
  {  immediate:true }
)

// ==================== 标签 ====================
// 2026-12-15 张总验收：推荐区数据源从「全站标签库」换成「当前用户自己用过的标签」
// （后端 /myLabels 聚合该用户所有笔记的 label，按最近使用排序）；
// 候选列表做成 computed：历史标签过滤掉已选中的，选中/取消选中自动进出候选
const historyLabels = ref<string[]>([])
const rawHistoryLabels = () => {
  myLabelsApi().then((res: any) => {
    if (res && res.code === 200) historyLabels.value = res.data || []
  })
}
const labelArr = computed(() =>
  historyLabels.value.filter((name) => !(formatData.value.label || []).includes(name))
)
// 标签弹窗
const visible = ref<boolean>(false)
const showlabel = ()=>{
  visible.value = true
}

const normalizeTags = (tags: string[]) => {
  return Array.from(new Set(tags.map((tag) => String(tag).trim()).filter(Boolean))).slice(0, 3)
}

// 增加标签
const addLabel = ()=>{
  const name = (inputValue.value || '').trim()
  if(!name) return
  if(formatData.value.label!.length >= 3){
    YkMessage({ type: 'warning', message: '最多添加 3 个标签' })
    return
  }
  if(!formatData.value.label!.includes(name)){
    formatData.value.label!.push(name)
  }
  // 管理员新建的标签顺手收进全站标签库；普通用户只挂在当前内容上
  if(userStore.role === 1 && !label.value.some((item) => String(item.label_name) === name)){
    confirm()
  }else{
    inputValue.value = ''
  }
}

// 选择标签
const selectLabel = (e:string)=>{
  if(formatData.value.label!.length < 3 && !formatData.value.label!.includes(e)){
    formatData.value.label!.push(e)
  }
}

// 删除标签（labelArr 是 computed，取消选中后该标签自动回到推荐候选）
const deleteLabel = (e:number|string)=>{
  formatData.value.label = (formatData.value.label as string[]).filter((tag: string) => tag !== e)
}

// ==================== 封面 ====================
// 数据库里只存后端返回的文件名，显示时再拼地址
const coverList = ref<UploadFile[]>([])
const coverModalShow = ref(false)

// 弹窗内上传成功：记入表单并自动关弹窗（封面只要一张，传完即关）
const coverSuccess = (file: UploadFile) => {
  formatData.value.cover = file.url
  syncCoverPreview()
  coverModalShow.value = false
}

const coverRemove = () => {
  formatData.value.cover = ''
  syncCoverPreview()
}

const syncCoverPreview = () => {
  const cover = formatData.value.cover
  coverList.value = cover
    ? [{ id: 0, url: cover, name: 'cover', status: 'success', uid: 1 }]
    : []
}

const emitFormData = () => {
  emits('formData', formatData.value)
}

const setFormData = (data: Partial<FormData>) => {
  formatData.value = {
    ...formatData.value,
    ...data,
    label: Array.isArray(data.label) ? normalizeTags(data.label) : formatData.value.label || [],
  }
  syncCoverPreview()
  syncSubsetName()
  emitFormData()
}

const applyAISuggestion = (suggestion: AISuggestion) => {
  const nextData: Partial<FormData> = {}
  if (suggestion.title) {
    nextData.title = suggestion.title
  }
  if (suggestion.introduce) {
    nextData.introduce = suggestion.introduce
  }
  if (suggestion.tags?.length) {
    nextData.label = suggestion.tags
  }
  if (suggestion.categoryName && subsetList.value?.length) {
    const category = subsetList.value.find((item: any) => {
      return item.name === suggestion.categoryName || item.subset_name === suggestion.categoryName
    })
    if (category) {
      nextData.subset_id = category.id
    }
  }
  setFormData(nextData)
}

defineExpose({
  applyAISuggestion,
  setFormData,
})

// 任何改动都同步给父组件（标题/简介/分类/标签/封面）
watch(formatData, emitFormData, {deep:true})

// 编辑模式：父组件拿到详情后回填
watch(
  ()=>props.form,
  (e)=>{
    if(!e) return
    formatData.value = {
      ...formatData.value,
      ...e,
      label: Array.isArray(e.label) ? normalizeTags(e.label) : [],
    }
    syncCoverPreview()
    syncSubsetName()
  },
  { immediate: true }
)

onMounted(()=>{
  rawSubset(props.classify)
  rawlabel()
  rawHistoryLabels()
})
</script>

<style lang="less" scoped>
.form {
  position: relative;//相对定位

  input{
    border: none;
    background: transparent;
    outline: none;

    &::placeholder{
      color: @gray-4;
    }
  }

  &__head{
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding-top: 16px;
  }

  &__title{
    // 图文笔记右侧有封面位，标题不要压到封面上
    width: 100%;
    box-sizing: border-box;
    padding-right: 120px;
    font-size: 26px;
    font-weight: 600;
  }

  &__meta{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: @space-l;

    // 图文笔记右上角的封面框宽 96px，标签行要给它让位，否则「插入标签」会叠在封面上
    &--with-cover{
      padding-right: 112px;
    }
  }

  .yk-dropdown{
    position: absolute;
    top: 0;
  }

  .yk-text-area{
    border: 0px solid transparent;
    border-radius: 0;
    background-color: transparent;//透明背景
    padding: 0px;
  }

  .introduce{
    width: 100%;
    border-bottom: 1px solid @gray-2;//下边框颜色
  }

  &__cover{
    position: absolute;
    top: 16px;
    right: 0;
  }

  /* 封面触发框/缩略图：96x96，样式与 UploadBox 触发框一致（虚线框、悬浮变蓝） */
  &__cover-trigger {
    width: 96px;
    height: 96px;
    box-sizing: border-box;
    border: 1px dashed @gray-4;
    border-radius: @radius-s;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    color: @font-color-s;
    cursor: pointer;
    transition: border-color @animatb, color @animatb;

    svg { width: 22px; height: 22px; }

    &:hover { border-color: @pcolor; color: @pcolor; }
  }

  /* 「封面 800x600」在 16px 下溢出框外，13px 收紧折行（与 UploadBox 同款处理） */
  &__cover-desc {
    font-size: 13px;
    line-height: 1.3;
    text-align: center;
    padding: 0 6px;
    word-break: break-all;
  }

  &__cover-item {
    width: 96px;
    height: 96px;
    border-radius: @radius-s;
    overflow: hidden;
    position: relative;
    box-sizing: border-box;
    border: 1px solid @line-color-s;
    background: @bg-color-m;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      cursor: pointer;
    }
  }

  &__cover-remove {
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

    svg { width: 14px; height: 14px; }
  }

  &__cover-item:hover &__cover-remove { display: inline-flex; }

  /* 封面上传弹窗：UploadBox 默认 inline-flex 会收缩，拉满宽度让拖拽区占满弹窗内容区 */
  &__cover-upload {
    display: block;

    :deep(.upload-box__drop) { width: 100%; }
  }

  /* 推荐标签区：最多两行，超出截断（后端已只给最近用过的 16 个） */
  &__label-rec{
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-height: 64px;
    overflow: hidden;
  }

  &__label-rec-empty{
    font-size: 14px;
    color: rgba(30, 32, 37, 0.45);
  }
}
</style>

<style lang="less">
.form{
  .yk-dropdown__title{
    width: 120px;
     height: 24px;
  }
}
</style>
