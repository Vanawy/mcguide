import com.google.gson.GsonBuilder;
import java.lang.reflect.Modifier;
import java.lang.reflect.ParameterizedType;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import net.minecraft.SharedConstants;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.Bootstrap;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.Mob;

/** Exports registry facts without constructing a world or exporting game assets. */
public class ExportMobTypes {
    public static void main(String[] args) throws Exception {
        SharedConstants.tryDetectVersion();
        Bootstrap.bootStrap();
        Set<EntityType<?>> classified = new HashSet<>();
        Set<String> mobs = new TreeSet<>();
        for (var field : EntityTypes.class.getDeclaredFields()) {
            if (!Modifier.isPublic(field.getModifiers()) || !Modifier.isStatic(field.getModifiers())
                    || field.getType() != EntityType.class) continue;
            if (!(field.getGenericType() instanceof ParameterizedType generic)
                    || !(generic.getActualTypeArguments()[0] instanceof Class<?> concrete)) {
                throw new IllegalStateException("Entity type lacks a concrete class: " + field.getName());
            }
            EntityType<?> type = (EntityType<?>) field.get(null);
            classified.add(type);
            if (Mob.class.isAssignableFrom(concrete)) {
                mobs.add(BuiltInRegistries.ENTITY_TYPE.getKey(type).toString());
            }
        }
        for (EntityType<?> type : BuiltInRegistries.ENTITY_TYPE) {
            if (!classified.contains(type)) {
                throw new IllegalStateException("Unclassified registry type: " + BuiltInRegistries.ENTITY_TYPE.getKey(type));
            }
        }
        var result = Map.of("minecraft", SharedConstants.getCurrentVersion().name(),
                "classified_entity_types", classified.size(), "mobs", mobs);
        Files.writeString(Path.of(args[0]), new GsonBuilder().disableHtmlEscaping().create().toJson(result));
        Bootstrap.realStdoutPrintln("Classified " + classified.size() + " entity types; exported " + mobs.size() + " mobs");
    }
}
