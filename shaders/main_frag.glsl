precision highp float;

varying vec2 vPos;
uniform vec2 windowSize;
uniform float time;
uniform float epsilon;

uniform float camDist;
uniform vec4 camRot;

const float VIEW_BOX_SIZE = 0.25;
const float FOV = 30.0;

const float MAX_DIST = 100.0;
const int MAX_STEPS = 500;


// SDFs

const int UNION_TYPE = 0;
const int INTERSECT_TYPE = 1;
const int DIFFERENCE_TYPE = 2;
const int BOX_TYPE = 3;
const int SPHERE_TYPE = 4;
const int CAPSULE_TYPE = 5;
const int TORUS_TYPE = 6;

// for operators, data1 and data2 are empty
struct SDF {
    int type;
    vec4 data1; // for shapes this has origin,
    vec4 data2; // for shapes this has size information
    vec4 color;
};

const int MAX_SDFS = 32;

uniform int sdfCount;
uniform SDF sdfArray[MAX_SDFS];

// camera rotation : pitch, yaw
mat3 rotationXY( vec2 angle ) {
	vec2 c = cos( angle );
	vec2 s = sin( angle );

	return mat3(
		c.y      ,  0.0, -s.y,
		s.y * s.x,  c.x,  c.y * s.x,
		s.y * c.x, -s.x,  c.y * c.x
	);
}

// SDF functions

float intersectSDF(float distA, float distB) {
    return max(distA, distB);
}

float unionSDF(float distA, float distB) {
    return min(distA, distB);
}

float differenceSDF(float distA, float distB) {
    return max(distA, -distB);
}

float boxSDF(vec3 p, vec3 o, vec3 b) {
    p = p - o;

    vec3 q = abs(p) - b;
    return length(max(q,0.0)) + min(max(q.x,max(q.y,q.z)),0.0);
}

vec3 boxNormal(vec3 p, vec3 o, vec3 b) {
    p = p - o;

    return sign(p)*normalize(max(abs(p)-b,0.0));
}

float sphereSDF(vec3 p, vec3 o, float r) {
    p = p - o;
    return length(p) - r;
}

vec3 sphereNormal(vec3 p, vec3 o, float r) {
    return normalize(p - o);
}

float capsuleSDF(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp( dot(pa,ba)/dot(ba,ba), 0.0, 1.0 );
  return length( pa - ba*h ) - r;
}

vec3 capsuleNormal(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp( dot(pa,ba)/dot(ba,ba), 0.0, 1.0 );
  return normalize(pa - ba*h);
}

float torusSDF(vec3 p, vec3 o, float outer, float inner) {
    p = p - o;

    vec2 q = vec2(length(p.xz)-outer,p.y);
    return length(q)-inner;
}

vec3 torusNormal(vec3 p, vec3 o, float outer, float inner) {
    p = p - o;

    // wrong
    return normalize( p*(dot(p,p)-inner*inner - outer*outer*vec3(1.0,1.0,-1.0)));
}

struct SceneDist {
    float dist;
    int operation;
};

SceneDist updateSceneDist(vec3 samplePoint, float currDist, int operation, SDF sdf, int i) {
    if (i >= sdfCount)
        return SceneDist(currDist, operation);

    if (sdf.type == UNION_TYPE || sdf.type == INTERSECT_TYPE || sdf.type == DIFFERENCE_TYPE) {
        return SceneDist(currDist, sdf.type);
    }

    float dist = MAX_DIST;

    if (sdf.type == BOX_TYPE) {
        dist = boxSDF(samplePoint, sdf.data1.xyz, sdf.data2.xyz);
    }

    if (sdf.type == SPHERE_TYPE) {
        dist = sphereSDF(samplePoint, sdf.data1.xyz, sdf.data2.x);
    }

    if (sdf.type == CAPSULE_TYPE) {
        dist = capsuleSDF(samplePoint, sdf.data1.xyz, sdf.data2.xyz, sdf.data1.w);
    }

    if (sdf.type == TORUS_TYPE) {
        dist = torusSDF(samplePoint, sdf.data1.xyz, sdf.data2.x, sdf.data2.y);
    }

    if (operation == UNION_TYPE) {
        dist = unionSDF(currDist, dist);
    }
    if (operation == INTERSECT_TYPE) {
        dist = intersectSDF(currDist, dist);
    }
    if (operation == DIFFERENCE_TYPE) {
        dist = differenceSDF(currDist, dist);
    }

    return SceneDist(dist, operation);
}

vec3 getNormal(SDF sdf, vec3 samplePoint, int operation) {
    vec3 normal = vec3(0.0, 0.0, 0.0);

    if (sdf.type == BOX_TYPE) {
        normal = boxNormal(samplePoint, sdf.data1.xyz, sdf.data2.xyz);
    }

    if (sdf.type == SPHERE_TYPE) {
        normal = sphereNormal(samplePoint, sdf.data1.xyz, sdf.data2.x);
    }

    if (sdf.type == CAPSULE_TYPE) {
        normal = capsuleNormal(samplePoint, sdf.data1.xyz, sdf.data2.xyz, sdf.data1.w);
    }

    if (sdf.type == TORUS_TYPE) {
        normal = torusNormal(samplePoint, sdf.data1.xyz, sdf.data2.x, sdf.data2.y);
    }

    if (operation == DIFFERENCE_TYPE)
        normal *= -1.0;

    return normal;
}

struct SceneResult {
    float dist;
    vec4 color;
    vec3 normal;
};

SceneResult sceneSDF(vec3 samplePoint) {
    float dist = MAX_DIST;
    bool reachedEnd = false;

    int operation = UNION_TYPE;

    vec4 color = vec4(0.0, 0.0, 0.0, 0.0);
    vec3 normal = vec3(0.0, 0.0, 0.0);

    int numHits = 0;

    for (int i = 0; i < MAX_SDFS; i++) {
        if (!reachedEnd) {
            float prevDist = dist;
            SDF sdf = sdfArray[i];
            SceneDist ret = updateSceneDist(samplePoint, dist, operation, sdf, i);

            if (ret.operation != operation)
                numHits = 0;

            dist = ret.dist;
            operation = ret.operation;

            if (dist <= epsilon && prevDist != dist) {
                if (operation != DIFFERENCE_TYPE)
                    color = sdf.color / 255.0;
                normal = getNormal(sdf, samplePoint, operation);
            }

            if (i >= sdfCount - 1)
                reachedEnd = true;
        }
    }

    return SceneResult(dist, color, normal);
}

// Helper funcs

vec3 getRayOrigin(vec2 screenCoord) {
    float aspect = windowSize.x / windowSize.y;
    return vec3(screenCoord.x * VIEW_BOX_SIZE * aspect, screenCoord.y * VIEW_BOX_SIZE, 0.0);
}

// get ray direction
vec3 getRayDirection( float fov, vec2 xy ) {
    float aspect = windowSize.x / windowSize.y;
    xy.x *= aspect;

	float cot_half_fov = tan( radians( 90.0 - fov * 0.5 ));
	float z = 0.5 * cot_half_fov;

	return normalize( vec3( xy, z ) );
}

// Phong
const vec3 LIGHT_POS = vec3(0.0, 2.5, -1.0);
const vec3 LIGHT_COLOR = vec3(1.0, 1.0, 1.0);

const float Ka = 0.25; // ambient strength
const float Kd = 1.0; // diffuse strength
const float Ks = 0.5; // specular strength

vec4 shadePhong(vec3 lightDir, vec3 viewDir, vec3 normal, vec3 ambientColor, vec3 diffuseColor, vec3 specularColor, float shininessVal) {
    vec3 lightNorm = normalize(lightDir);

    // Lambertian diffuse
    float lambertian = max(dot(normal, lightNorm), 0.0);
    float specular = 0.0;
    if(lambertian > 0.0) {
        vec3 reflectDir = reflect(-lightNorm, normal);      // Reflected light vector
        vec3 viewNorm = normalize(-viewDir); // Vector to viewer
        // Compute the specular term
        float specAngle = max(dot(reflectDir, viewNorm), 0.0);
        specular = pow(specAngle, shininessVal);
    }
    return vec4(Ka * ambientColor +
                Kd * lambertian * diffuseColor +
                Ks * specular * specularColor, 1.0);
}

// Frag

void main() {
    vec2 uv = gl_FragCoord.xy / windowSize * 2.0 - 1.0;

	vec3 camOrigin = vec3( 0.0, 0.0, -camDist );

    vec2 rot = vec2(radians(camRot.x + camRot.z * time), radians(camRot.y + camRot.w * time));

	mat3 rotMat = rotationXY(rot);
	mat3 lightRot = rotationXY(rot);

    vec3 lightPos = LIGHT_POS * lightRot;

    vec3 origin = rotMat * (camOrigin + getRayOrigin(uv));
    vec3 direction = rotMat * getRayDirection(FOV, uv);

    vec4 color = vec4(0.0, 0.0, 0.0, 1.0);

    vec3 pos = origin;
    float dist = 0.0;

    for (int steps = 0; steps < MAX_STEPS; steps++) {
        SceneResult res = sceneSDF(pos);

        if (res.dist <= epsilon) {
            vec3 ambientColor = res.color.rgb;
            vec3 diffuseColor = res.color.rgb;
            vec3 specularColor = LIGHT_COLOR;
            vec3 lightColor = LIGHT_COLOR;

            vec3 lightDir = lightPos - pos;
            vec3 viewDir = direction;

            float shininess = 50.0;

            color = shadePhong(lightDir, viewDir, res.normal, ambientColor, diffuseColor, specularColor, shininess);
            break;
        }

        pos += direction * res.dist;
        dist += res.dist;

        if (dist >= MAX_DIST)
            break;
    }

    gl_FragColor = color;
}