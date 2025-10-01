// most stuff is done in the fragment shader

attribute vec4 a_position;

varying vec2 vPos;

void main() {
    gl_Position = a_position;
    vPos = vec2(a_position.x, a_position.y);
}