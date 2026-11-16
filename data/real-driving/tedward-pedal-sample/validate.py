import subprocess,json,csv,hashlib
from pathlib import Path
p=Path(__file__).resolve().parent;results={};times={}
for name in ['source_excerpt.mp4','composite.mp4','front.mp4','pedal.mp4']:
 f=p/name
 x=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate,time_base,start_time,duration,nb_frames:format=duration,size','-of','json',str(f)]))
 r=subprocess.run(['ffmpeg','-v','error','-i',str(f),'-f','null','-'],capture_output=True,text=True)
 x['decode_ok']=r.returncode==0 and not r.stderr.strip(); x['decode_errors']=r.stderr
 assert x['decode_ok'], (name,r.stderr)
 results[name]=x
 if name!='source_excerpt.mp4':
  frames=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp','-of','json',str(f)]))['frames']
  times[name]=[a['best_effort_timestamp'] for a in frames]
assert times['front.mp4']==times['pedal.mp4']
assert len(times['composite.mp4'])==len(times['front.mp4'])
offsets={c-f for c,f in zip(times['composite.mp4'],times['front.mp4'])}
assert offsets=={960},offsets
scene = subprocess.run(['ffmpeg','-hide_banner','-i',str(p/'composite.mp4'),'-vf',"select='gt(scene,0.22)',showinfo",'-an','-f','null','-'],capture_output=True,text=True,check=True)
scene_count = scene.stderr.count('pts_time:')
results.update({'front_pedal_frame_timestamps_equal':True,'frame_count':len(times['front.mp4']),'composite_minus_derived_pts_seconds':.016,'sensor_sync_error_seconds':None,'sensor_sync_status':'unknown; editor-composited video only','scene_check':{'threshold':.22,'selected_clip_detections':scene_count}})
(p/'validation.json').write_text(json.dumps(results,indent=2)+'\n')
with (p/'frame_mapping.csv').open('w') as f:
 w=csv.writer(f, lineterminator="\n");w.writerow(['frame_index','composite_pts_s','front_pts_s','pedal_pts_s','nominal_youtube_time_s'])
 for i,(c,t) in enumerate(zip(times['composite.mp4'],times['front.mp4'])):w.writerow([i,f'{c/60000:.6f}',f'{t/60000:.6f}',f'{t/60000:.6f}',f'{893+c/60000:.6f}'])
print(json.dumps(results,indent=2))
