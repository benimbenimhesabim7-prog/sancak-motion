// SPDX-License-Identifier: GPL-3.0-or-later
// KinemIQ + Quaternius CC0. Keep the original case on disk.
export const base='../Eklentiler2/free-game-animations/pack/';
const names={
 "Action_dance": "Dans",
 "Action_interact": "Etkileşim",
 "Action_pick_up_from_a_table": "Masadan al",
 "Action_sit_down": "Otur",
 "Action_stand_up_from_sitting": "Otururken kalk",
 "Block_with_the_sword": "Kılıçla blok",
 "Death_fall_backwards": "Geriye devril",
 "Dodge_roll": "Kaçış taklası",
 "Hit_knockback": "Darbeyle savrul",
 "Hit_to_the_chest": "Göğse darbe",
 "Hit_to_the_head": "Başa darbe",
 "Idle_arms_folded_waiting": "Kollar bağlı",
 "Idle_crouching": "Çömelerek bekle",
 "Idle_relaxed": "Rahat duruş",
 "Idle_sitting": "Oturarak bekle",
 "Idle_talking": "Konuşma",
 "Idle_with_a_sword": "Kılıçla gard",
 "Idle_zombie": "Zombi duruşu",
 "Jump_in_the_air": "Sıçrama • Havada",
 "Jump_landing": "Sıçrama • İniş",
 "Jump_take_off": "Sıçrama • Kalkış",
 "Move_climb_up_1_m": "1 m tırmanış",
 "Move_get_up_from_the_ground": "Yerden kalk",
 "Punch_cross_right_2": "Sağ direkt",
 "Punch_hook_right_2": "Sağ kroşe",
 "Punch_jab_left_2": "Sol direkt",
 "Run_jog_forwards": "Hafif koşu",
 "Run_sprint": "Sprint",
 "Strike_zombie_scratch": "Pençe darbesi",
 "Sword_slash": "Kılıç savuruşu",
 "Walk_carrying": "Yükle yürü",
 "Walk_crouched_forwards": "Çömelerek yürü",
 "Walk_formal": "Resmî yürüyüş",
 "Walk_forwards": "İleri yürü",
 "Walk_zombie_forwards": "Zombi yürüyüşü"
};
const ids=Object.keys(names).map(k=>['k-'+k.toLowerCase().replaceAll('_','-'),k]);
export const kinFiles=Object.fromEntries(ids);
export const kinTitles=Object.fromEntries(ids.map(([k,file])=>[k,names[file]]));
export const kinPath=id=>base+'GLB/'+kinFiles[id]+'.glb';
