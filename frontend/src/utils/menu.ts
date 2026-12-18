// 总览页数据卡配置（菜单导航已迁入 components/bar/SidebarNav.vue 的双层结构，此处不再维护菜单列表）
// total	该模块的数据总量（如笔记数、图片数等）。
// • null：表示尚未加载或无法获取总数（可能需异步请求）
// • 0：表示已知总数为 0（数据已加载，但确实没有内容）
export const overLink = [
  {
    path:'',
    name:'本地文件',
    total:'0M',
    bgColor:'180deg,#2b5aedcc 0%,#2B5AED 100%',
  },
  {
    path:'/editarticle',
    name:'图文笔记',
    total:0,
    bgColor:'180deg, #ff600829 0%, #ff60083d 100%',
  },
  {
    path:'/editgallery',
    name:'图片图库',
    total:0,
    bgColor:'180deg, #25df0629 0%, #25df063d 100%',
  },
  {
    path:'/editdiary',
    name:'随笔合集',
    total:0,
    bgColor:'180deg, #00c9f529 0%, #00c9f53d 100%',
  }
]
