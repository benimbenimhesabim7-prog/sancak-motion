# SPDX-License-Identifier: GPL-3.0-or-later
"""Keep the FBX skin cluster's relative transform consistent with both bind matrices."""
from contextlib import contextmanager
import numpy as np

@contextmanager
def relative_matrices():
 from io_scene_fbx import export_fbx_bin as writer
 usual_pose=writer.fbx_data_bindpose_element
 usual_array=writer.elem_data_single_float64_array
 mesh=None
 pending=None
 def pose(*args,**kwargs):
  nonlocal mesh
  result=usual_pose(*args,**kwargs)
  mesh=np.asarray(result[0],dtype=np.float64)
  return result
 def array(elem,name,values):
  nonlocal pending
  # A near-vertical bone magnifies float drift when the SDK factors Euler angles.
  # Project tiny shear onto the closest orthogonal basis, keeping scale and translation.
  if name in (b'Matrix',b'TransformLink',b'TransformAssociateModel') and len(values)==16:
   absolute=np.asarray(values,dtype=np.float64).reshape(4,4).T.copy()
   r=absolute[:3,:3]
   scales=np.linalg.norm(r,axis=0)
   if np.all(scales>1.e-12):
    unit=r/scales
    if np.max(np.abs(unit.T@unit-np.eye(3)))<.0002:
     u,_,vh=np.linalg.svd(unit)
     if np.max(np.abs(scales-1))<.0002:scales=np.ones(3)
     absolute[:3,:3]=(u@vh)*scales
     values=tuple(absolute.T.flatten())
  if name==b'Transform' and mesh is not None and elem.id==b'Deformer':
   assert pending is None
   pending=elem
   return
  if name==b'TransformLink' and pending is elem:
   bone=np.asarray(values,dtype=np.float64).reshape(4,4).T
   local=np.linalg.solve(bone,mesh)
   if not np.isfinite(local).all():raise ValueError('Geçersiz bağlama matrisi')
   usual_array(elem,b'Transform',tuple(local.T.flatten()))
   pending=None
  return usual_array(elem,name,values)
 try:
  writer.fbx_data_bindpose_element=pose
  writer.elem_data_single_float64_array=array
  yield
  assert pending is None
 finally:
  writer.fbx_data_bindpose_element=usual_pose
  writer.elem_data_single_float64_array=usual_array
