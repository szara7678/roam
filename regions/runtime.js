// There is one projected coordinate frame per active simulation.
export const names={seoul:'서울',daegu:'대구',seongju:'성주'};
export const regionIds=Object.keys(names);
export const regionalRoutes={
  daegu:['daegu','Dongseong-ro','동성로','東城路'],
  dongdaegu:['daegu','Dongdaegu Station','동대구역','東大邱駅'],
  suseong:['daegu','Suseong Lake','수성못','寿城池'],
  knu:['daegu','Kyungpook National University','경북대학교','慶北大学校'],
  duryu:['daegu','Duryu Park','두류공원','頭流公園'],
  seongju:['seongju','Seongju-eup','성주읍','星州邑'],
  gacheon:['seongju','Gacheon-myeon','가천면','伽泉面'],
  geumsu:['seongju','Geumsugangsan-myeon','금수강산면','金水江山面'],
};
export const areaRegion=id=>Object.hasOwn(regionalRoutes,id)?regionalRoutes[id][0]:'seoul';
export const coverCredit='© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium';

export const seoul={id:'seoul',origin:[37.57245,126.97688],metresPerDegree:[88342,110993],bounds:[-18768,-14321,18277,15973]};
export let active=seoul;
export function activate(meta,districts,overview,cover) {
  active=meta.region?{...meta,id:meta.region,districts,overview,cover}:seoul;
}
export function project(lat,lon) {
  const [north,west]=active.origin,[e,s]=active.metresPerDegree;
  return [(lon-west)*e,(north-lat)*s];
}
export function gps(x,z) {
  const [lat,lon]=active.origin,[e,s]=active.metresPerDegree;
  return [+(lat-z/s).toFixed(7),+(lon+x/e).toFixed(7)];
}
export function regionLinks(){
  return '<div class="region-links">'+regionIds.map(id=>
    '<a href="./?region='+id+'&amp;lang='+document.documentElement.lang+'" '+(id===active.id?'aria-current="page"':'')+'>'+names[id]+'</a>'
  ).join('')+'</div>';
}
