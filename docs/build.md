# Development notes

Run build.ps1 on Windows x64. SDK details are in Runtime/WebView2.txt. See [README](../README.md) for native helpers.

Run **./Tests/Public/smoke.ps1** in a graphical session after building. It checks the rig and writes a project and screenshots to Tests/qa7100. Historical tests and choreography scripts require private fixtures.

To regenerate Mesh2Motion modules, install TypeScript 6.0.3 locally and run **node Tools/pack.cjs**.

For camera tracking, review the MediaPipe model terms and obtain pose_landmarker_lite.task from the URL in Eklentiler4/sources.json. Check its SHA-256 against the manifest and place it under Eklentiler4/vision.
