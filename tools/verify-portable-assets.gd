extends SceneTree
## Godot: godot --headless --script /absolute/path/verify-portable-assets.gd -- /absolute/path/GLB

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() != 1:
		push_error("Pass the folder containing the standalone GLB files after --.")
		quit(2)
		return
	var dir := DirAccess.open(args[0])
	if dir == null:
		push_error("Cannot open GLB folder.")
		quit(2)
		return
	var files := dir.get_files()
	files.sort()
	var checked: int = 0
	var failed: int = 0
	for filename in files:
		if not filename.to_lower().ends_with(".glb"):
			continue
		var document := GLTFDocument.new()
		var state := GLTFState.new()
		state.handle_binary_image = GLTFState.HANDLE_BINARY_EMBED_AS_UNCOMPRESSED
		var err := document.append_from_file(args[0].path_join(filename), state)
		var asset: Node = document.generate_scene(state) if err == OK else null
		var count := count_meshes(asset)
		if count == 0:
			push_error("%s did not produce mesh geometry, Godot error %d" % [filename, err])
			failed += 1
		else:
			print("GLB_OK ", filename, " ", count, " meshes")
		if asset != null:
			asset.free()
		checked += 1
	print("Checked %d GLBs, %d failures" % [checked, failed])
	quit(0 if checked > 0 and failed == 0 else 1)

func count_meshes(node: Node) -> int:
	if node == null:
		return 0
	var count := 1 if (node is MeshInstance3D or node is ImporterMeshInstance3D) and node.mesh != null else 0
	for child in node.get_children():
		count += count_meshes(child)
	return count
