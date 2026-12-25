# SPDX-License-Identifier: GPL-3.0-or-later
"""Offline 1080p H.264. Verify the final movie by opening it in a fresh Blender scene."""
from pathlib import Path
import bpy,sys
folder,n=sys.argv[sys.argv.index('--')+1:]
src=Path(folder).resolve()
assert src.parent==Path(__file__).resolve().parents[1]/'Runtime/jobs'
frames=sorted(src.glob('frame?????.jpg'))
assert len(frames)==int(n) and all(f.name=='frame%05d.jpg'%i for i,f in enumerate(frames,1))
out=src/'preview.mp4'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.view_settings.view_transform='Standard'
r=scene.render
r.resolution_x=1920;r.resolution_y=1080;r.resolution_percentage=100
r.fps=30;r.fps_base=1
scene.frame_start=1;scene.frame_end=len(frames)
strip=scene.sequence_editor_create().strips.new_image('Hareket',str(frames[0]),channel=1,frame_start=1)
for f in frames[1:]:strip.elements.append(f.name)
strip.frame_final_duration=len(frames)
r.image_settings.media_type='VIDEO';r.image_settings.file_format='FFMPEG'
ff=r.ffmpeg
ff.format='MPEG4';ff.codec='H264';ff.constant_rate_factor='HIGH';ff.ffmpeg_preset='GOOD';ff.audio_codec='NONE'
r.filepath=str(out)
assert bpy.ops.render.render(animation=True)=={'FINISHED'} and out.stat().st_size>1000
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
movie=scene.sequence_editor_create().strips.new_movie('Kontrol',str(out),channel=1,frame_start=1)
assert movie.frame_duration==len(frames) and movie.elements[0].orig_width==1920 and movie.elements[0].orig_height==1080
print('MP4 PASS 1920x1080',len(frames),out.stat().st_size)
