#!/usr/bin/env python3
"""Build a single-file scene page that opens by double-click, with no link, query string or server.

Usage (from the folder that holds humanoid_methods_workshop.html):
    python3 scenes/build-standalone.py lesson-05-creator lesson-05 lesson-05-scene.html [presenter]

The optional presenter (west_monk, east_monk, west_nun, east_nun) overrides the scene's own.

It copies the studio page, sets the scene name, and inlines scenes/director.js, the scene script
and the narration clips from scenes/audio/<audio-folder>/. Re-run it after changing any of those.
"""
import base64, os, sys
scene, audio, out = sys.argv[1], sys.argv[2], sys.argv[3]
who = sys.argv[4] if len(sys.argv) > 4 else None
html = open('humanoid_methods_workshop.html').read()
clips = {}
adir = os.path.join('scenes', 'audio', audio)
for f in sorted(os.listdir(adir)):
    mime = {'.ogg': 'audio/ogg', '.m4a': 'audio/mp4'}.get(os.path.splitext(f)[1])
    if mime:
        clips[f] = 'data:%s;base64,%s' % (mime, base64.b64encode(open(os.path.join(adir, f), 'rb').read()).decode())
import json
head = '<script>window.CATECHISM_SCENE=%s;window.CATECHISM_SCENE_INLINE=true;window.CATECHISM_AUDIO=%s;</script>\n' % (json.dumps(scene), json.dumps(clips))
if who: head += '<script>window.CATECHISM_PRESENTER=%s;</script>\n' % json.dumps(who)
env = os.path.join(adir, 'envelope.js')
if os.path.exists(env): head += '<script>\n%s</script>\n' % open(env).read()
tail = ''.join('<script>\n%s\n</script>\n' % open(os.path.join('scenes', n)).read().replace('</script', '<\\/script') for n in ('director.js', scene + '.js'))
i = html.index('</head>'); html = html[:i] + head + html[i:]
j = html.rindex('</body>'); html = html[:j] + tail + html[j:]
open(out, 'w').write(html)
print(out, len(html) // 1024, 'KB,', len(clips), 'clips')
