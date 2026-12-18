<template>
  <div class="files">
    <div class="files_tool" v-show="selectedFilesId.length>0">
      <yk-space align="center">
        <yk-checkbox :checked="checkedAll" :indeterminate="indeterminate" @change="handleChangeAll">
          全选
        </yk-checkbox>
        <yk-text>已选择{{selectedFilesId.length}}项内容</yk-text>
        <yk-text type="primary" style="cursor: pointer" @click="removeAll">取消选择</yk-text>
      </yk-space>
      <yk-space align="center">
        <IconDeleteOutline class="files_tool-delete" @click="deleteFiles"/>
        <yk-popconfirm
      title="选择分组" placement="bottomRight" trigger="click" @cancel="cancel" @confirm="confirm">
      <IconSwitchOutline class="files_tool-switch"/>
      <template #content>
        <yk-scrollbar height="148px" class="subset">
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
    </div>
    <div class="files_main" v-if="files.length">
      <FilesItem v-for="item in files"  :data="item" :key="item.id" @delete="deleteFile" @selected="selectFile" @changeSubsetId="changeSubset"/>
    </div>
    <div class="files_empty" v-else-if="loaded">
      <yk-empty description="这里还没有文件，点右上角「上传文件」试试" type="secondary"></yk-empty>
    </div>
    <div class="pagination" v-show="count/props.pageSize > 1">
      <yk-pagination :total="count" size="m" @change="changePage" :default-page-size="props.pageSize"></yk-pagination>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch} from 'vue'
import { YkMessage } from '@yike-design/ui'
import FilesItem from './files-item.vue'
import { useSubsetStore } from '../../store/subset';
import { useSubset } from '../../hooks/subset';
import { useCode } from '../../hooks/code'
import { useUserStore } from '../../store/user'
import { deleteFileApi, removeFileApi, getFileApi } from '../../api/index'

const userStore = useUserStore()

const {tackleCode}=useCode()
// 移动 / 删除后分组数量会变，重新拉一次分组统计
const { rawSubset } = useSubset()

//store
const subsetStore = useSubsetStore();

type FileProps ={
  pageSize:number;
  subsetId:number|string
}

const props=withDefaults(defineProps<FileProps>(),{ // ① 声明 props 类型
  pageSize:16,                                       // ② 设置默认值
  subsetId:-1,
})

//总数（首次请求返回前为 0）
const count = ref<number>(0)

// 首次请求是否已返回（避免加载前闪一下空状态）
const loaded = ref(false)

// 数据内容
const files=ref<any[]>([]);

// 请求
type Request={
  token:string;
  pageSize:number;//单页条数
  nowPage:number;//当前页
  count:boolean;
  subsetId?:number|string;
}

const request:Request={// 当前第1页
  token:userStore.token,
  pageSize:props.pageSize,
  nowPage:1,
  subsetId:props.subsetId,
  count:false,
}

// 获取数据
const drawData = (e: boolean) => {
  request.count = e;

  getFileApi(request).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      const data = res.data || {}
      if (e) {
        count.value = data.count
      }
      // 加入选择项
      const list = Array.isArray(data.list) ? data.list : []
      for (let i = 0; i < list.length; i++) {
        list[i].selected = false;
      }
      files.value = list
      loaded.value = true
    }
  })
}

// 清空选择
const clearSelection = () => {
  selectedFilesId.value = []
  checkedAll.value = false
  indeterminate.value = false
  files.value = files.value.map((file: any) => ({ ...file, selected: false }))
}

// 头部操作
const checkedAll = ref(false)// 全选框是否勾选
const indeterminate = ref(false)// 半选状态（部分选中时显示横线）

const handleChangeAll = (value: boolean) => {// 点击全选时切换状态
  checkedAll.value = value
  indeterminate.value = false
  selectedFilesId.value = [];
  files.value = files.value.map((file: any) => {
    if(value) {
      selectedFilesId.value.push(file.id);
    }
    return { ...file, selected: value }
  });
}

//取消选择
const removeAll=()=>{
  clearSelection()
}

//被选中图片ID的数组
const selectedFilesId = ref<number[]>([]);

//选择操作
const selectFile=(e:any)=>{
  for(let i=0;i<files.value.length;i++){
    if(files.value[i].id==e.id){
      const newSelectedState = !files.value[i].selected;
      files.value[i] = { ...files.value[i], selected: newSelectedState };

      if(newSelectedState){
        selectedFilesId.value.push(e.id);
      }else{
        selectedFilesId.value.splice(selectedFilesId.value.indexOf(e.id),1);
      }
      //半选与全选
      indeterminate.value = selectedFilesId.value.length > 0 && selectedFilesId.value.length < files.value.length
      checkedAll.value = selectedFilesId.value.length === files.value.length
    }
  }
}

// 删除单张文件
const deleteFile = (id: number, url: string) => {
  const payload = {
    token: userStore.token,
    filesId: id,
    filesUrl: url,
  }
  deleteFileApi(payload).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      YkMessage({ type: 'success', message: '删除成功' })
      // 重新拉取，保证分页和分组数量正确
      afterChanged()
    }
  })
}

// 全部删除
const deleteFiles = () => {
  if (selectedFilesId.value.length > 0) {
    const payload = {
      token: userStore.token,
      filesId: selectedFilesId.value.join(','),
      filesUrl: files.value
        .filter((file: any) => selectedFilesId.value.includes(file.id))
        .map((file: any) => file.url),
    }

    deleteFileApi(payload).then((res: any) => {
      if (tackleCode(res.code, res.message)) {
        YkMessage({ type: 'success', message: '删除成功' })
        afterChanged()
      }
    })
  }
}

// 翻页（选择不跨页保留）
const changePage=(e:number)=>{
  request.nowPage=e;
  clearSelection()
  drawData(false);
}

// 切换单张文件分组
const changeSubset = (e: any) => {
  const payload = {
    token: userStore.token,
    id: e.id,
    subsetId: e.subsetId,
  }
  removeFileApi(payload).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      YkMessage({ type: 'success', message: '移动完成' })
      afterChanged()
    }
  })
}

// 增删改后：当前页删空了就退回上一页，再刷新列表与分组统计
const afterChanged = () => {
  if (files.value.length <= 1 && request.nowPage > 1) {
    request.nowPage -= 1
  }
  clearSelection()
  drawData(true)
  rawSubset(2)
}

//分类选择
const subsetSelectedId=ref<number | string>();
//切换 分组
const changeOption=(e:number | string)=>{
  subsetSelectedId.value=e;
}

function cancel() {
  // 关掉弹层即可
}

// 切换多张文件分组
function confirm() {
  if (subsetSelectedId.value === undefined) {
    YkMessage({ type: 'warning', message: '请选择分组' })
    return
  }
  const payload = {
    token: userStore.token,
    fileId: selectedFilesId.value.join(','),
    subsetId: subsetSelectedId.value,
  }
  removeFileApi(payload).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      YkMessage({ type: 'success', message: '移动完成' })
      subsetSelectedId.value = undefined
      afterChanged()
    }
  })
}

watch(
  props,()=>{
  // 查询数据
  request.subsetId=props.subsetId;
  request.nowPage=1;
  loaded.value = false
  drawData(true);
})

onMounted(()=>{
  drawData(true);// 页面刚打开时，首次加载数据+总数
})

defineExpose({ refresh: afterChanged })

</script>

<style lang="less" scoped>
.files{
  padding:@space-xl;
  border-radius: @radius-m;
  background: @bg-color-l;
  width: 100%;
  box-sizing: border-box;

  &_tool{
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: @space-l;
    border-radius: @radius-m;
    background: @bg-color-m;

    &-delete,&-switch{
      color: @font-color-s;
      width: 20px;
      height: 20px;
      cursor: pointer;
      &:hover{
        color: @font-color-l;
      }
    }

  }
  &_main{
    padding:24px 0 32px;
    display: grid;
    grid-template-columns: repeat(auto-fill,200px);
    row-gap:32px;
    column-gap:24px;
    justify-content: center;
  }
  &_empty{
    height: 400px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .pagination{
    padding:@space-l 0 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    width: 100%;
  }
}
</style>
