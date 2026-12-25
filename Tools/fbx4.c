// SPDX-License-Identifier: GPL-3.0-or-later
#include <stdio.h>
#include "ufbx.h"
int main(int argc, char **argv) {
    ufbx_load_opts opt = {0};
    ufbx_error err = {0};
    opt.load_external_files = false;
    opt.ignore_embedded = true;
    opt.temp_allocator.memory_limit = 384u*1024*1024;
    opt.result_allocator.memory_limit = 512u*1024*1024;
    ufbx_scene *s = ufbx_load_file("result.fbx",&opt,&err);
    if (!s) {
        char msg[512]; ufbx_format_error(msg,sizeof(msg),&err);
        puts(msg); return 1;
    }
    printf("meshes=%zu bones=%zu stacks=%zu curves=%zu skins=%zu\n",s->meshes.count,s->bones.count,s->anim_stacks.count,s->anim_curves.count,s->skin_deformers.count);
    int ok = argc==4 && (argv[1][0]=='0' || s->bones.count) && (argv[2][0]=='0' || (s->anim_stacks.count && s->anim_curves.count)) && (argv[3][0]=='0' || s->meshes.count);
    ufbx_free_scene(s);
    return ok ? 0 : 2;
}
