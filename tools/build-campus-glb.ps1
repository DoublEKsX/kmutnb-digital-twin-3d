# Procedural generator for assets/kmutnb-campus.glb (glTF 2.0 binary)
# Detailed KMUTNB Faculty of Engineering campus: Buildings 81-89 + 95, roads, landscape, rooftop scanner joint.
# Geometry is shared: one unit cube (per material) + one low-poly icosahedron, placed via node TRS.
param([string]$OutPath = '')
$ErrorActionPreference = 'Stop'
if (-not $OutPath) { $OutPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'assets\kmutnb-campus.glb' }

$bin = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($bin)
$bufferViews = New-Object System.Collections.ArrayList
$accessors = New-Object System.Collections.ArrayList
$nodes = New-Object System.Collections.ArrayList
$script:treeN = 0
$script:lampN = 0

function Align4 { while ($bin.Position % 4 -ne 0) { $bw.Write([byte]0) } }

function Add-FloatView([float[]]$data, [int]$target) {
  Align4
  $off = [int]$bin.Position
  foreach ($v in $data) { $bw.Write([float]$v) }
  $len = [int]$bin.Position - $off
  return $bufferViews.Add(@{ buffer = 0; byteOffset = $off; byteLength = $len; target = $target })
}

function Add-U16View([int[]]$data) {
  Align4
  $off = [int]$bin.Position
  foreach ($v in $data) { $bw.Write([uint16]$v) }
  $len = [int]$bin.Position - $off
  $bv = $bufferViews.Add(@{ buffer = 0; byteOffset = $off; byteLength = $len; target = 34963 })
  Align4
  return $bv
}

# ---------- Unit cube (24 verts, flat normals) ----------
$h = 0.5
$cubePos = @(
  -$h,-$h,$h,  $h,-$h,$h,  $h,$h,$h,  -$h,$h,$h,
   $h,-$h,-$h, -$h,-$h,-$h, -$h,$h,-$h,  $h,$h,-$h,
  -$h,$h,$h,   $h,$h,$h,   $h,$h,-$h, -$h,$h,-$h,
  -$h,-$h,-$h, $h,-$h,-$h, $h,-$h,$h, -$h,-$h,$h,
   $h,-$h,$h,  $h,-$h,-$h, $h,$h,-$h,  $h,$h,$h,
  -$h,-$h,-$h, -$h,-$h,$h, -$h,$h,$h, -$h,$h,-$h
)
$cubeNrm = @(
  0,0,1, 0,0,1, 0,0,1, 0,0,1,
  0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
  0,1,0, 0,1,0, 0,1,0, 0,1,0,
  0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0,
  1,0,0, 1,0,0, 1,0,0, 1,0,0,
  -1,0,0, -1,0,0, -1,0,0, -1,0,0
)
$cubeIdx = New-Object System.Collections.Generic.List[int]
for ($f = 0; $f -lt 6; $f++) {
  $o = $f * 4
  $cubeIdx.Add($o); $cubeIdx.Add($o + 1); $cubeIdx.Add($o + 2)
  $cubeIdx.Add($o); $cubeIdx.Add($o + 2); $cubeIdx.Add($o + 3)
}
$bvCP = Add-FloatView $cubePos 34962
$accCP = $accessors.Add(@{ bufferView = $bvCP; componentType = 5126; count = 24; type = 'VEC3'; min = @(-0.5, -0.5, -0.5); max = @(0.5, 0.5, 0.5) })
$bvCN = Add-FloatView $cubeNrm 34962
$accCN = $accessors.Add(@{ bufferView = $bvCN; componentType = 5126; count = 24; type = 'VEC3' })
$bvCI = Add-U16View $cubeIdx.ToArray()
$accCI = $accessors.Add(@{ bufferView = $bvCI; componentType = 5123; count = 36; type = 'SCALAR' })

# ---------- Low-poly icosahedron (tree crowns, flat shaded, diameter ~1) ----------
$t = (1.0 + [Math]::Sqrt(5.0)) / 2.0
$iv = @(@(-1, $t, 0), @(1, $t, 0), @(-1, (-$t), 0), @(1, (-$t), 0), @(0, -1, $t), @(0, 1, $t), @(0, -1, (-$t)), @(0, 1, (-$t)), @($t, 0, -1), @($t, 0, 1), @((-$t), 0, -1), @((-$t), 0, 1))
$verts = @()
foreach ($v in $iv) {
  $l = [Math]::Sqrt($v[0] * $v[0] + $v[1] * $v[1] + $v[2] * $v[2])
  $verts += , @(($v[0] / $l * 0.5), ($v[1] / $l * 0.5), ($v[2] / $l * 0.5))
}
$faces = @(0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11, 1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8, 3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9, 4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1)
$icoPos = New-Object System.Collections.Generic.List[float]
$icoNrm = New-Object System.Collections.Generic.List[float]
for ($i = 0; $i -lt $faces.Count; $i += 3) {
  $a = $verts[$faces[$i]]; $b = $verts[$faces[$i + 1]]; $c = $verts[$faces[$i + 2]]
  $ux = $b[0] - $a[0]; $uy = $b[1] - $a[1]; $uz = $b[2] - $a[2]
  $vx = $c[0] - $a[0]; $vy = $c[1] - $a[1]; $vz = $c[2] - $a[2]
  $nx = $uy * $vz - $uz * $vy; $ny = $uz * $vx - $ux * $vz; $nz = $ux * $vy - $uy * $vx
  $cx = $a[0] + $b[0] + $c[0]; $cy = $a[1] + $b[1] + $c[1]; $cz = $a[2] + $b[2] + $c[2]
  if (($nx * $cx + $ny * $cy + $nz * $cz) -lt 0) { $tmp = $b; $b = $c; $c = $tmp; $nx = -$nx; $ny = -$ny; $nz = -$nz }
  $nl = [Math]::Sqrt($nx * $nx + $ny * $ny + $nz * $nz)
  $nx /= $nl; $ny /= $nl; $nz /= $nl
  foreach ($p in @($a, $b, $c)) {
    $icoPos.Add($p[0]); $icoPos.Add($p[1]); $icoPos.Add($p[2])
    $icoNrm.Add($nx); $icoNrm.Add($ny); $icoNrm.Add($nz)
  }
}
$ip = $icoPos.ToArray()
$mn = @(1e9, 1e9, 1e9); $mx = @(-1e9, -1e9, -1e9)
for ($i = 0; $i -lt $ip.Length; $i += 3) {
  for ($k = 0; $k -lt 3; $k++) {
    if ($ip[$i + $k] -lt $mn[$k]) { $mn[$k] = [double]$ip[$i + $k] }
    if ($ip[$i + $k] -gt $mx[$k]) { $mx[$k] = [double]$ip[$i + $k] }
  }
}
$bvIP = Add-FloatView $ip 34962
$accIP = $accessors.Add(@{ bufferView = $bvIP; componentType = 5126; count = 60; type = 'VEC3'; min = $mn; max = $mx })
$bvIN = Add-FloatView $icoNrm.ToArray() 34962
$accIN = $accessors.Add(@{ bufferView = $bvIN; componentType = 5126; count = 60; type = 'VEC3' })

# ---------- Materials (cube mesh index == material index) ----------
function Mat($name, $r, $g, $b, $metal, $rough, $emis) {
  $m = @{ name = $name; pbrMetallicRoughness = @{ baseColorFactor = @([double]$r, [double]$g, [double]$b, 1.0); metallicFactor = [double]$metal; roughnessFactor = [double]$rough } }
  if ($emis) { $m.emissiveFactor = $emis }
  return $m
}
$materials = @(
  (Mat 'ConcreteWhite' 0.92 0.93 0.94 0.02 0.72),
  (Mat 'Glass'         0.09 0.17 0.26 0.75 0.12),
  (Mat 'KMUTNBRed'     0.58 0.07 0.10 0.10 0.45),
  (Mat 'RoofGrey'      0.60 0.64 0.68 0.25 0.60),
  (Mat 'Paving'        0.70 0.71 0.72 0.00 0.90),
  (Mat 'Lawn'          0.20 0.46 0.19 0.00 0.95),
  (Mat 'CyanSensor'    0.10 0.75 0.95 0.30 0.25 @(0.05, 0.45, 0.60)),
  (Mat 'Asphalt'       0.13 0.14 0.16 0.00 0.95),
  (Mat 'Leaf'          0.17 0.42 0.16 0.00 0.85),
  (Mat 'Trunk'         0.33 0.22 0.14 0.00 0.90),
  (Mat 'WarmCream'     0.86 0.82 0.73 0.02 0.75),
  (Mat 'DarkMetal'     0.20 0.22 0.25 0.60 0.40),
  (Mat 'LineWhite'     0.94 0.94 0.90 0.00 0.60),
  (Mat 'SevenGreen'    0.02 0.48 0.24 0.10 0.50),
  (Mat 'SevenOrange'   0.95 0.42 0.06 0.10 0.50),
  (Mat 'Leaf2'         0.27 0.55 0.21 0.00 0.85),
  (Mat 'LobbyGlass'    0.42 0.60 0.74 0.50 0.08),
  (Mat 'LampGlow'      1.00 0.90 0.70 0.00 0.40 @(1.0, 0.82, 0.5))
)
$MESH_ICO_LEAF = $materials.Count
$MESH_ICO_LEAF2 = $materials.Count + 1

# ---------- Node helpers ----------
$root = $nodes.Add(@{ name = 'KMUTNB_Engineering_Campus'; children = (New-Object System.Collections.ArrayList) })

function Add-Group([int]$parent, [string]$name, $extras = $null, $translation = $null) {
  $n = @{ name = $name; children = (New-Object System.Collections.ArrayList) }
  if ($extras) { $n.extras = $extras }
  if ($translation) { $n.translation = $translation }
  $idx = $nodes.Add($n)
  [void]$nodes[$parent].children.Add($idx)
  return $idx
}

function Add-Box([int]$parent, [string]$name, [int]$mat, [double]$w, [double]$hgt, [double]$d, [double]$x, [double]$y0, [double]$z, [string]$axis = '', [double]$deg = 0) {
  $n = @{ name = $name; mesh = $mat; translation = @($x, ($y0 + $hgt / 2.0), $z); scale = @($w, $hgt, $d) }
  if ($axis) {
    $r = $deg * [Math]::PI / 180.0
    $s = [Math]::Sin($r / 2.0); $c = [Math]::Cos($r / 2.0)
    if ($axis -eq 'y') { $n.rotation = @(0.0, $s, 0.0, $c) }
    elseif ($axis -eq 'z') { $n.rotation = @(0.0, 0.0, $s, $c) }
    else { $n.rotation = @($s, 0.0, 0.0, $c) }
  }
  $idx = $nodes.Add($n)
  [void]$nodes[$parent].children.Add($idx)
  return $idx
}

function Add-Ico([int]$parent, [string]$name, [int]$mesh, [double]$sx, [double]$sy, [double]$sz, [double]$x, [double]$yc, [double]$z) {
  $idx = $nodes.Add(@{ name = $name; mesh = $mesh; translation = @($x, $yc, $z); scale = @($sx, $sy, $sz) })
  [void]$nodes[$parent].children.Add($idx)
  return $idx
}

# Ribbon-window floors: glass core + white floor slabs
function Add-Floors([int]$p, [string]$prefix, [double]$x, [double]$z, [double]$w, [double]$d, [int]$floors, [double]$flH, [double]$y0) {
  $total = $floors * $flH
  [void](Add-Box $p ($prefix + '_Glass') 1 ($w - 0.5) $total ($d - 0.5) $x $y0 $z)
  for ($f = 1; $f -le $floors; $f++) {
    [void](Add-Box $p ($prefix + '_Slab' + $f) 0 ($w + 0.3) 0.6 ($d + 0.3) $x ($y0 + $f * $flH - 0.6) $z)
  }
  return ($y0 + $total)
}

function Add-FinsX([int]$p, [string]$prefix, [int]$count, [double]$x0, [double]$x1, [double]$zFace, [double]$y0, [double]$hgt) {
  for ($i = 0; $i -lt $count; $i++) {
    $tt = if ($count -eq 1) { 0.5 } else { $i / ($count - 1) }
    $x = $x0 + ($x1 - $x0) * $tt
    [void](Add-Box $p ($prefix + '_Fin' + $i) 0 0.22 $hgt 0.55 $x $y0 $zFace)
  }
}

function Add-FinsZ([int]$p, [string]$prefix, [int]$count, [double]$z0, [double]$z1, [double]$xFace, [double]$y0, [double]$hgt) {
  for ($i = 0; $i -lt $count; $i++) {
    $tt = if ($count -eq 1) { 0.5 } else { $i / ($count - 1) }
    $z = $z0 + ($z1 - $z0) * $tt
    [void](Add-Box $p ($prefix + '_Fin' + $i) 0 0.55 $hgt 0.22 $xFace $y0 $z)
  }
}

function Add-HVAC([int]$p, [string]$prefix, [double]$x, [double]$y0, [double]$z) {
  [void](Add-Box $p ($prefix + '_HVAC') 3 3.0 1.2 2.0 $x $y0 $z)
  [void](Add-Box $p ($prefix + '_FanA') 11 1.0 0.3 1.0 ($x - 0.7) ($y0 + 1.2) $z)
  [void](Add-Box $p ($prefix + '_FanB') 11 1.0 0.3 1.0 ($x + 0.7) ($y0 + 1.2) $z)
}

function Add-Tree([int]$p, [double]$x, [double]$z, [double]$s) {
  $script:treeN++
  $n = $script:treeN
  [void](Add-Box $p ('Tree_Trunk' + $n) 9 (0.35 * $s) (2.4 * $s) (0.35 * $s) $x 0 $z)
  [void](Add-Ico $p ('Tree_Crown' + $n) $MESH_ICO_LEAF (3.4 * $s) (3.0 * $s) (3.4 * $s) $x (3.4 * $s) $z)
  [void](Add-Ico $p ('Tree_CrownB' + $n) $MESH_ICO_LEAF2 (2.2 * $s) (2.0 * $s) (2.2 * $s) ($x + 0.6 * $s) (4.6 * $s) ($z - 0.4 * $s))
}

function Add-Lamp([int]$p, [double]$x, [double]$z) {
  $script:lampN++
  $n = $script:lampN
  [void](Add-Box $p ('Lamp_Pole' + $n) 11 0.2 4.6 0.2 $x 0 $z)
  [void](Add-Box $p ('Lamp_Head' + $n) 17 0.8 0.25 0.8 $x 4.6 $z)
}

# =====================================================================
# SITE: plaza, roads, markings
# =====================================================================
$gnd = Add-Group $root 'Campus_Ground' @{ pickable = $false; castShadow = $false }
[void](Add-Box $gnd 'Ground_Plaza' 4 124 0.4 112 0 -0.4 -9.5)
[void](Add-Box $gnd 'Road_South' 7 128 0.08 10.5 0 0 41)
[void](Add-Box $gnd 'Road_North' 7 120 0.08 5.6 -2 0 -32.6)
[void](Add-Box $gnd 'Road_West' 7 6.6 0.08 70 -35.2 0 -3)
[void](Add-Box $gnd 'Road_InnerLane' 7 37 0.08 4.4 3.5 0 -14.4)
[void](Add-Box $gnd 'Parking_East' 7 20 0.08 60 43.5 0 0)
for ($x = -60; $x -le 60; $x += 6) {
  if ($x -ge 2 -and $x -le 14) { continue }
  [void](Add-Box $gnd ('Lane_S' + $x) 12 2.8 0.02 0.22 $x 0.08 41)
}
for ($x = -58; $x -le 54; $x += 6) { [void](Add-Box $gnd ('Lane_N' + $x) 12 2.8 0.02 0.18 $x 0.08 -32.6) }
for ($z = -26; $z -le 30; $z += 6) { [void](Add-Box $gnd ('Lane_W' + $z) 12 0.18 0.02 2.8 -35.2 0.08 $z) }
for ($z = -27; $z -le 27; $z += 3) {
  [void](Add-Box $gnd ('Park_L' + $z) 12 4.4 0.02 0.14 38.5 0.08 $z)
  [void](Add-Box $gnd ('Park_R' + $z) 12 4.4 0.02 0.14 48.5 0.08 $z)
}
for ($x = 3.5; $x -le 12.6; $x += 1.2) { [void](Add-Box $gnd ('Zebra' + $x) 12 0.6 0.02 8.5 $x 0.08 41) }

# =====================================================================
# LANDSCAPE: courtyard, monument, park, trees, lamps
# =====================================================================
$land = Add-Group $root 'Campus_Landscape' @{ pickable = $false }
[void](Add-Box $land 'Courtyard_Lawn' 5 35 0.15 23 1.5 0 1.5)
[void](Add-Box $land 'Courtyard_PathA' 10 38 0.05 2.4 1.5 0.15 1.5 'y' 33.3)
[void](Add-Box $land 'Courtyard_PathB' 10 38 0.05 2.4 1.5 0.15 1.5 'y' -33.3)
[void](Add-Box $land 'Courtyard_Hub' 10 7 0.08 7 1.5 0.15 1.5)
[void](Add-Box $land 'Courtyard_HubB' 10 7 0.08 7 1.5 0.15 1.5 'y' 45)
[void](Add-Box $land 'Monument_Base' 0 2.8 0.5 2.8 1.5 0.23 1.5)
[void](Add-Box $land 'Monument_Pillar' 2 1.0 3.2 1.0 1.5 0.73 1.5)
[void](Add-Box $land 'Monument_Cap' 6 1.3 0.3 1.3 1.5 3.93 1.5)
[void](Add-Box $land 'North_Park_Lawn' 5 44 0.12 22 32 0 -48)

$trees = @(
  @(-12, 8, 1.0), @(-12, -5, 0.9), @(15, 8, 1.05), @(15, -5, 0.95),
  @(-5, 11.2, 0.85), @(8, 11.2, 0.85), @(-5, -8.2, 0.85), @(8, -8.2, 0.85),
  @(-28, 33.4, 1.0), @(-20, 33.4, 0.95), @(-12, 33.4, 1.0), @(-4, 33.4, 0.95),
  @(56, -22, 1.1), @(56, -8, 1.0), @(56, 8, 1.1), @(56, 22, 1.0),
  @(-57.5, -26, 1.1), @(-57.5, -14, 1.0), @(-57.5, 10, 1.1), @(-57.5, 22, 1.0),
  @(16, -42, 1.0), @(24, -54, 1.1), @(32, -42, 0.95), @(40, -54, 1.05), @(48, -42, 1.0),
  @(16, -54, 0.9), @(48, -54, 0.95), @(-40, -61, 0.9), @(-15, -61, 0.9), @(4, -61, 0.9)
)
foreach ($tr in $trees) { Add-Tree $land $tr[0] $tr[1] $tr[2] }
foreach ($lx in @(-48, -36, -24, -12, 0, 36, 48)) { Add-Lamp $land $lx 35.5 }
foreach ($lz in @(-24, -12, 0, 12, 24)) { Add-Lamp $land -31.8 $lz }
foreach ($lz in @(-26, -13, 13, 26)) { Add-Lamp $land 33.2 $lz }

# =====================================================================
# BUILDING 81 - Administration wing + stair tower + auditorium
# =====================================================================
$b81 = Add-Group $root 'Building_81' @{ label = '81'; title = 'Building 81 - Engineering Administration'; floors = '4 floors + auditorium wing'; dept = 'Dean Office, Academic Services, Vijitwatee Hall' }
$mx81 = -11.5; $mz81 = 23.5
[void](Add-Box $b81 'B81_Plinth' 4 36.6 0.5 14.6 $mx81 0 $mz81)
[void](Add-Box $b81 'B81_GF_Core' 10 33.8 3.2 9.6 $mx81 0.5 $mz81)
[void](Add-Box $b81 'B81_GF_Glass' 16 34.0 2.6 9.9 $mx81 0.7 $mz81)
for ($i = 0; $i -le 8; $i++) {
  $cx = $mx81 - 16.5 + $i * (33.0 / 8.0)
  [void](Add-Box $b81 ('B81_ColS' + $i) 0 0.55 3.3 0.55 $cx 0.5 ($mz81 + 6.4))
  [void](Add-Box $b81 ('B81_ColN' + $i) 0 0.55 3.3 0.55 $cx 0.5 ($mz81 - 6.4))
}
[void](Add-Box $b81 'B81_Canopy' 0 36.2 0.55 14.0 $mx81 3.8 $mz81)
[void](Add-Box $b81 'B81_Fascia' 2 36.25 0.35 0.25 $mx81 3.9 ($mz81 + 7.02))
$top81 = Add-Floors $b81 'B81_Upper' $mx81 $mz81 35 11.4 3 3.5 4.35
Add-FinsX $b81 'B81_S' 12 ($mx81 - 15.5) ($mx81 + 15.5) ($mz81 + 5.95) 4.35 10.5
Add-FinsX $b81 'B81_N' 12 ($mx81 - 15.5) ($mx81 + 15.5) ($mz81 - 5.95) 4.35 10.5
[void](Add-Box $b81 'B81_EndWall' 0 1.2 14.35 11.8 ($mx81 - 17.2) 0.5 $mz81)
[void](Add-Box $b81 'B81_Parapet' 3 35.6 0.9 12.0 $mx81 $top81 $mz81)
Add-HVAC $b81 'B81_A' ($mx81 - 7) ($top81 + 0.9) $mz81
Add-HVAC $b81 'B81_B' ($mx81 + 6) ($top81 + 0.9) $mz81

$tx81 = 8.2; $tz81 = 25.1
[void](Add-Box $b81 'B81_Tower' 0 6.2 18.2 13.8 $tx81 0 $tz81)
[void](Add-Box $b81 'B81_TowerGlass' 16 2.4 15.6 14.1 ($tx81 - 0.9) 1.2 $tz81)
[void](Add-Box $b81 'B81_TowerFin' 2 0.7 17.8 14.3 ($tx81 + 1.4) 0.4 $tz81)
[void](Add-Box $b81 'B81_TowerCrown' 3 6.6 0.8 14.2 $tx81 18.2 $tz81)
[void](Add-Box $b81 'B81_ATM' 11 2.4 2.8 1.8 ($tx81 - 3.6) 0.5 ($tz81 + 6.4))
[void](Add-Box $b81 'B81_ATM_Sign' 6 2.5 0.6 1.9 ($tx81 - 3.6) 3.3 ($tz81 + 6.4))

$ex = 22.5; $ez = 24.1
[void](Add-Box $b81 'B81_Aud_Plinth' 4 23.9 0.5 19.2 $ex 0 $ez)
[void](Add-Box $b81 'B81_Aud_Base' 10 22.5 4.2 17.8 $ex 0.5 $ez)
[void](Add-Box $b81 'B81_Aud_Glass' 1 21.9 9.5 17.2 $ex 4.7 $ez)
foreach ($sx in @(-1, 1)) { foreach ($sz in @(-1, 1)) {
  [void](Add-Box $b81 ('B81_Aud_Pier' + $sx + $sz) 0 1.8 15.2 1.8 ($ex + $sx * 10.35) 0.5 ($ez + $sz * 8.0))
} }
[void](Add-Box $b81 'B81_Aud_Band1' 0 22.9 0.8 18.2 $ex 8.2 $ez)
[void](Add-Box $b81 'B81_Aud_Band2' 0 22.9 0.8 18.2 $ex 12.0 $ez)
[void](Add-Box $b81 'B81_Aud_Cap' 0 23.3 1.2 18.6 $ex 14.8 $ez)
[void](Add-Box $b81 'B81_Aud_Monitor' 3 18.0 2.2 13.3 $ex 16.0 $ez)
[void](Add-Box $b81 'B81_Aud_MonitorTop' 0 18.3 0.4 13.6 $ex 18.2 $ez)
[void](Add-Box $b81 'B81_Portico' 0 11.0 4.2 3.2 $ex 0.5 34.0)
[void](Add-Box $b81 'B81_PorticoRoof' 2 11.2 0.5 3.4 $ex 4.7 34.0)
[void](Add-Box $b81 'B81_PorticoDoors' 16 9.2 3.6 0.4 $ex 0.5 33.2)

# =====================================================================
# BUILDING 82 - Production Engineering (twin wings)
# =====================================================================
$b82 = Add-Group $root 'Building_82' @{ label = '82'; title = 'Building 82 - Production Engineering'; floors = '3-4 floors (twin wing)'; dept = 'Production Engineering, CNC & Manufacturing Labs' }
$wx82 = -26.4; $wz82 = 2.2
[void](Add-Box $b82 'B82W_Plinth' 4 10.0 0.4 22.7 $wx82 0 $wz82)
$top82w = Add-Floors $b82 'B82W' $wx82 $wz82 8.8 21.5 4 3.3 0.4
Add-FinsZ $b82 'B82W' 8 ($wz82 - 9.5) ($wz82 + 9.5) ($wx82 - 4.55) 0.4 13.2
[void](Add-Box $b82 'B82W_Roof' 3 7.2 1.0 19.1 $wx82 $top82w $wz82)
Add-HVAC $b82 'B82W' $wx82 ($top82w + 1.0) ($wz82 + 5)

$ex82 = -19.5; $ez82 = -4.0
[void](Add-Box $b82 'B82E_Plinth' 4 8.8 0.4 21.5 $ex82 0 $ez82)
[void](Add-Box $b82 'B82E_GF' 10 6.6 2.8 19.7 ($ex82 - 0.4) 0.4 $ez82)
for ($i = 0; $i -le 5; $i++) {
  [void](Add-Box $b82 ('B82E_Col' + $i) 0 0.45 2.8 0.45 ($ex82 + 3.6) 0.4 ($ez82 - 9.25 + $i * 3.7))
}
[void](Add-Box $b82 'B82E_Slab0' 0 8.3 0.6 21.0 $ex82 3.2 $ez82)
$top82e = Add-Floors $b82 'B82E' $ex82 $ez82 7.8 20.5 2 3.4 3.8
[void](Add-Box $b82 'B82E_Roof' 3 6.4 0.9 18.5 $ex82 $top82e $ez82)
[void](Add-Box $b82 'B82_StairCore' 2 3.2 12.6 3.2 -22.6 0 -9.0)

# =====================================================================
# BUILDING 83 - Mechanical & Aerospace (north-west)
# =====================================================================
function Add-LowRiseHall([int]$g, [string]$p, [double]$cx, [double]$cz, [double]$len, [double]$clX, [double]$hvacX) {
  $dep = 11.2
  [void](Add-Box $g ($p + '_Plinth') 4 ($len + 1.4) 0.45 ($dep + 1.4) $cx 0 $cz)
  $tp = Add-Floors $g $p $cx $cz $len $dep 3 3.4 0.45
  [void](Add-Box $g ($p + '_EndW') 0 1.0 10.2 11.5 ($cx - $len / 2 + 0.3) 0.45 $cz)
  [void](Add-Box $g ($p + '_EndE') 0 1.0 10.2 11.5 ($cx + $len / 2 - 0.3) 0.45 $cz)
  Add-FinsX $g ($p + '_S') 10 ($cx - $len / 2 + 2.2) ($cx + $len / 2 - 2.2) ($cz + 5.95) 2.0 7.5
  Add-FinsX $g ($p + '_N') 10 ($cx - $len / 2 + 2.2) ($cx + $len / 2 - 2.2) ($cz - 5.95) 2.0 7.5
  [void](Add-Box $g ($p + '_EntryCore') 2 3.0 12.5 1.0 $cx 0 ($cz + 6.1))
  [void](Add-Box $g ($p + '_Roof') 3 $len 0.5 $dep $cx $tp $cz)
  [void](Add-Box $g ($p + '_Clerestory') 0 15.5 2.3 8.6 $clX ($tp + 0.5) $cz)
  [void](Add-Box $g ($p + '_ClerestoryGlass') 16 15.0 1.2 8.8 $clX ($tp + 0.95) $cz)
  [void](Add-Box $g ($p + '_ClerestoryRoof') 3 16.0 0.5 9.2 $clX ($tp + 2.8) $cz)
  Add-HVAC $g $p $hvacX ($tp + 0.5) $cz
}
$b83 = Add-Group $root 'Building_83' @{ label = '83'; title = 'Building 83 - Mechanical & Aerospace Eng.'; floors = '3 floors + clerestory'; dept = 'Mechanical & Aerospace Engineering (MAE)' }
Add-LowRiseHall $b83 'B83' -12.5 -23.5 27.5 -9.3 -22.0

# =====================================================================
# BUILDING 84 - Electrical & Computer (north-east)
# =====================================================================
$b84 = Add-Group $root 'Building_84' @{ label = '84'; title = 'Building 84 - Electrical & Computer Eng.'; floors = '3 floors + raised roof bay'; dept = 'Electrical & Computer Engineering (ECE)' }
Add-LowRiseHall $b84 'B84' 17.5 -23.5 26.5 14.0 26.3

# =====================================================================
# BUILDING 85 - High-bay workshop with gable roof
# =====================================================================
$b85 = Add-Group $root 'Building_85' @{ label = '85'; title = 'Building 85 - Engineering Workshops'; floors = '2 floors (high-bay)'; dept = 'ECE & Industrial Engineering Practical Labs' }
$x85 = 28; $z85 = -2
[void](Add-Box $b85 'B85_Plinth' 4 11.4 0.4 20.7 $x85 0 $z85)
[void](Add-Box $b85 'B85_Body' 10 10.2 7.6 19.5 $x85 0.4 $z85)
[void](Add-Box $b85 'B85_Clerestory' 1 10.45 1.8 17.3 $x85 5.2 $z85)
for ($i = -1; $i -le 1; $i++) {
  [void](Add-Box $b85 ('B85_DoorE' + $i) 11 0.3 3.4 3.6 ($x85 + 5.13) 0.4 ($z85 + $i * 5.8))
  [void](Add-Box $b85 ('B85_DoorW' + $i) 11 0.3 3.4 3.6 ($x85 - 5.13) 0.4 ($z85 + $i * 5.8))
}
for ($i = -2; $i -le 2; $i++) { [void](Add-Box $b85 ('B85_Pilaster' + $i) 0 10.7 7.6 0.5 $x85 0.4 ($z85 + $i * 4.4)) }
[void](Add-Box $b85 'B85_Eave' 0 11.0 0.5 20.3 $x85 8.0 $z85)
[void](Add-Box $b85 'B85_RoofL' 3 5.9 0.35 20.5 ($x85 - 2.75) (9.5 - 0.175) $z85 'z' 19.98)
[void](Add-Box $b85 'B85_RoofR' 3 5.9 0.35 20.5 ($x85 + 2.75) (9.5 - 0.175) $z85 'z' -19.98)
[void](Add-Box $b85 'B85_Ridge' 2 0.7 0.4 20.7 $x85 10.3 $z85)

# =====================================================================
# BUILDING 86 - 13-storey Chemical & Materials tower
# =====================================================================
$b86 = Add-Group $root 'Building_86' @{ label = '86'; title = 'Building 86 - Chemical & Materials Tower'; floors = '13 floors'; dept = 'Chemical Eng. (ChE) & Materials/Production Tech. (MPTE)' }
$x86 = -6.5; $z86 = -47.5
[void](Add-Box $b86 'B86_Plinth' 4 16.0 0.8 23.4 $x86 0 $z86)
[void](Add-Box $b86 'B86_Podium' 10 14.4 4.2 21.8 $x86 0.8 $z86)
[void](Add-Box $b86 'B86_Lobby' 16 14.7 3.4 18.0 $x86 1.0 $z86)
[void](Add-Box $b86 'B86_PodiumRed' 2 14.6 4.0 1.2 $x86 0.8 ($z86 + 11.2))
$top86 = Add-Floors $b86 'B86' $x86 $z86 13.6 21.0 12 3.45 5.0
for ($i = -2; $i -le 2; $i++) { [void](Add-Box $b86 ('B86_Pier' + $i) 0 14.45 41.4 0.9 $x86 5.0 ($z86 + $i * 4.4)) }
[void](Add-Box $b86 'B86_RedBlade' 2 1.4 44.0 21.6 ($x86 + 7.0) 0.8 $z86)
foreach ($sx in @(-1, 1)) { foreach ($sz in @(-1, 1)) {
  [void](Add-Box $b86 ('B86_EndBlade' + $sx + $sz) 0 2.2 43.0 1.2 ($x86 + $sx * 5.7) 0.8 ($z86 + $sz * 10.6))
} }
[void](Add-Box $b86 'B86_Crown' 0 14.6 1.4 22.0 $x86 $top86 $z86)
[void](Add-Box $b86 'B86_Penthouse' 3 11.0 3.2 16.0 $x86 ($top86 + 1.4) ($z86 - 1.0))
[void](Add-Box $b86 'B86_PenthouseTop' 2 11.4 0.5 16.4 $x86 ($top86 + 4.6) ($z86 - 1.0))
Add-HVAC $b86 'B86' $x86 ($top86 + 1.4) ($z86 + 8.6)

# Articulated rooftop wind turbine on Building 86 (Turbine_Rotor rotates around Z shaft)
$wt = Add-Group $root 'Wind_Turbine' @{ title = 'Rooftop Wind Turbine (Bldg 86)'; floors = 'Articulated Z-Axis Rotor'; dept = 'KMUTNB Renewable Energy & Wind Telemetry' } @($x86, ($top86 + 5.1), ($z86 - 1.0))
[void](Add-Box $wt 'Wind_Pad' 4 3.6 0.6 3.6 0 0 0)
[void](Add-Box $wt 'Wind_MastLow' 0 1.3 5.5 1.3 0 0.6 0)
[void](Add-Box $wt 'Wind_MastTop' 0 0.95 5.0 0.95 0 6.1 0)
[void](Add-Box $wt 'Wind_Nacelle' 0 2.1 2.1 4.8 0 10.6 -0.7)
[void](Add-Box $wt 'Wind_NacelleStripe' 2 2.2 0.55 4.3 0 11.4 -0.7)
[void](Add-Box $wt 'Wind_Beacon' 6 0.9 0.7 0.9 0 12.7 -1.8)

$tr = Add-Group $wt 'Turbine_Rotor' @{ axis = 'z'; title = 'Wind Turbine Rotor'; floors = '3-Blade Z-Axis Pivot'; dept = 'Aerodynamic Rotor Assembly' } @(0.0, 11.65, 1.95)
[void](Add-Box $tr 'Rotor_Collar' 11 1.7 1.7 0.6 0 -0.85 -0.1)
[void](Add-Box $tr 'Rotor_Nose' 2 1.3 1.3 1.2 0 -0.65 0.5)
foreach ($deg in @(0, 120, 240)) {
  $rad = $deg * [Math]::PI / 180.0
  $arm = Add-Group $tr ('Blade_Arm_' + $deg) $null $null
  $nodes[$arm].rotation = @(0.0, 0.0, [Math]::Sin($rad / 2.0), [Math]::Cos($rad / 2.0))
  [void](Add-Box $arm ('Blade_Body_' + $deg) 0 0.9 7.8 0.24 0 0.7 0.05)
  [void](Add-Box $arm ('Blade_Tip_' + $deg) 2 0.68 1.2 0.22 0 8.5 0.05)
}

# =====================================================================
# BUILDING 88 - 5-storey Logistics (louvers)
# =====================================================================
$b88 = Add-Group $root 'Building_88' @{ label = '88'; title = 'Building 88 - Materials Handling & Logistics'; floors = '5 floors'; dept = 'Materials Handling & Logistics Eng. (MHLE)' }
$x88 = -25.5; $z88 = -47.0
[void](Add-Box $b88 'B88_Plinth' 4 19.1 0.5 18.6 $x88 0 $z88)
[void](Add-Box $b88 'B88_Lobby' 16 15.1 3.5 14.6 $x88 0.5 $z88)
foreach ($sx in @(-1, 0, 1)) { foreach ($sz in @(-1, 0, 1)) {
  if ($sx -eq 0 -and $sz -eq 0) { continue }
  [void](Add-Box $b88 ('B88_Col' + $sx + $sz) 0 0.8 3.7 0.8 ($x88 + $sx * 8.15) 0.5 ($z88 + $sz * 7.9))
} }
$top88 = Add-Floors $b88 'B88' $x88 $z88 17.5 17.0 4 3.7 4.2
for ($f = 1; $f -le 4; $f++) { [void](Add-Box $b88 ('B88_Louver' + $f) 3 18.2 0.28 17.7 $x88 (4.2 + ($f - 1) * 3.7 + 1.5) $z88) }
[void](Add-Box $b88 'B88_Parapet' 0 18.1 1.0 17.6 $x88 $top88 $z88)
[void](Add-Box $b88 'B88_Skylight' 16 5.5 1.5 5.5 $x88 ($top88 + 1.0) $z88)
[void](Add-Box $b88 'B88_StairCore' 2 3.0 22.0 3.0 ($x88 + 8.6) 0 ($z88 + 7.3))
Add-HVAC $b88 'B88' ($x88 - 4.5) ($top88 + 1.0) ($z88 - 4.0)

# =====================================================================
# BUILDING 89 - 8-storey Civil & IEE (three bays)
# =====================================================================
$b89 = Add-Group $root 'Building_89' @{ label = '89'; title = 'Building 89 - Civil & Instrumentation Eng.'; floors = '8 floors'; dept = 'Civil Eng. (CE) & Instrumentation/Electronics (IEE)' }
$x89 = -47.0; $z89 = -3.0
[void](Add-Box $b89 'B89_Plinth' 4 15.5 0.6 31.0 $x89 0 $z89)
[void](Add-Box $b89 'B89_Spine' 10 10.1 28.0 27.0 $x89 0.6 $z89)
$bays = @(@(-9.2, 8.4, 13.5), @(0.0, 8.8, 12.3), @(9.2, 8.4, 13.5))
$k = 0
foreach ($bay in $bays) {
  $k++
  $zc = $z89 + $bay[0]; $bd = $bay[1]; $bayW = $bay[2]
  $tp = Add-Floors $b89 ('B89_Bay' + $k) $x89 $zc $bayW $bd 8 3.5 0.6
  foreach ($sx in @(-1, 1)) { foreach ($sz in @(-1, 1)) {
    [void](Add-Box $b89 ('B89_Rib' + $k + $sx + $sz) 0 1.1 28.6 1.1 ($x89 + $sx * ($bayW / 2 - 0.2)) 0.6 ($zc + $sz * ($bd / 2 - 0.55)))
  } }
  [void](Add-Box $b89 ('B89_Cap' + $k) 3 ($bayW + 0.4) 0.9 ($bd + 0.4) $x89 $tp $zc)
}
[void](Add-Box $b89 'B89_RedCoreE' 2 0.8 30.8 2.2 ($x89 + 6.25) 0 $z89)
[void](Add-Box $b89 'B89_RedCoreW' 2 0.8 30.8 2.2 ($x89 - 6.25) 0 $z89)
[void](Add-Box $b89 'B89_Crown' 0 6.2 2.4 10.5 $x89 29.5 $z89)
Add-HVAC $b89 'B89_N' $x89 29.5 ($z89 - 9.2)
Add-HVAC $b89 'B89_S' $x89 29.5 ($z89 + 9.2)

# =====================================================================
# BUILDING 95 - 7-Eleven (context)
# =====================================================================
$b95 = Add-Group $root 'Building_95' @{ label = '95'; title = 'Building 95 - 7-Eleven'; floors = '1 floor'; dept = 'Convenience store (campus context)' }
$x95 = -45.5; $z95 = -47.0
[void](Add-Box $b95 'B95_Plinth' 4 13.0 0.2 12.0 $x95 0 $z95)
[void](Add-Box $b95 'B95_Body' 11 11.5 6.2 10.5 $x95 0.2 $z95)
[void](Add-Box $b95 'B95_Front' 16 9.0 2.8 0.3 $x95 0.4 ($z95 + 5.35))
[void](Add-Box $b95 'B95_StripeGreen' 13 11.7 0.45 10.7 $x95 5.0 $z95)
[void](Add-Box $b95 'B95_StripeOrange' 14 11.7 0.35 10.7 $x95 5.45 $z95)

# =====================================================================
# Serialize GLB
# =====================================================================
Align4
$binBytes = $bin.ToArray()

foreach ($n in $nodes) {
  if ($n.ContainsKey('children')) {
    if ($n.children.Count -gt 0) { $n.children = [int[]]$n.children.ToArray() } else { $n.Remove('children') }
  }
}

$meshes = New-Object System.Collections.ArrayList
for ($m = 0; $m -lt $materials.Count; $m++) {
  [void]$meshes.Add(@{ name = ('Cube_' + $materials[$m].name); primitives = @( @{ attributes = @{ POSITION = $accCP; NORMAL = $accCN }; indices = $accCI; material = $m } ) })
}
[void]$meshes.Add(@{ name = 'Ico_Leaf'; primitives = @( @{ attributes = @{ POSITION = $accIP; NORMAL = $accIN }; material = 8 } ) })
[void]$meshes.Add(@{ name = 'Ico_Leaf2'; primitives = @( @{ attributes = @{ POSITION = $accIP; NORMAL = $accIN }; material = 15 } ) })

$gltf = @{
  asset = @{ version = '2.0'; generator = 'KMUTNB Digital Twin Builder v2' }
  scene = 0
  scenes = @( @{ nodes = @(0) } )
  nodes = @($nodes)
  meshes = @($meshes)
  materials = $materials
  buffers = @( @{ byteLength = $binBytes.Length } )
  bufferViews = @($bufferViews)
  accessors = @($accessors)
}

$jsonStr = $gltf | ConvertTo-Json -Depth 12 -Compress
$jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonStr)
$jsonPad = (4 - ($jsonBytes.Length % 4)) % 4
$jsonPaddedLen = $jsonBytes.Length + $jsonPad
$totalLen = 12 + 8 + $jsonPaddedLen + 8 + $binBytes.Length

$fs = [System.IO.File]::Open($OutPath, [System.IO.FileMode]::Create)
$out = New-Object System.IO.BinaryWriter($fs)
$out.Write([uint32]0x46546C67)
$out.Write([uint32]2)
$out.Write([uint32]$totalLen)
$out.Write([uint32]$jsonPaddedLen)
$out.Write([uint32]0x4E4F534A)
$out.Write($jsonBytes)
for ($p = 0; $p -lt $jsonPad; $p++) { $out.Write([byte]0x20) }
$out.Write([uint32]$binBytes.Length)
$out.Write([uint32]0x004E4942)
$out.Write($binBytes)
$out.Close()
$fs.Close()
Write-Host ("Wrote {0} ({1} bytes, {2} nodes, {3} trees, {4} lamps)" -f $OutPath, (Get-Item $OutPath).Length, $nodes.Count, $script:treeN, $script:lampN)
