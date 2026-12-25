# SPDX-License-Identifier: GPL-3.0-or-later
from pathlib import Path
import importlib.util,sys
base=Path(__file__).resolve().parents[1]
def modules():
 import bpy
 if bpy.app.background:
  import types
  # The Blender background worker has no viewport, so skip GPU-only drawing.
  draw=types.ModuleType('balance_point.draw')
  draw.draw_bp=lambda *args:None
  sys.modules['balance_point.draw']=draw
 for name,folder in [('rigger','Rigger/rigger'),('balance_point','Balance-Point'),('ragdoll_kitten','ragdoll_kitten/src')]:
  if name in sys.modules:
   yield sys.modules[name]
   continue
  path=base/'Kaynak'/folder/'__init__.py'
  spec=importlib.util.spec_from_file_location(name,path)
  module=importlib.util.module_from_spec(spec)
  sys.modules[name]=module
  spec.loader.exec_module(module)
  module.register()
  print('STUDIO registered',name,flush=True)
  yield module
